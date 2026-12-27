#!/usr/bin/env python3
# 拾光镇可重复浏览器验收：隔离世界 + 无头 Chrome；不使用正式存档，不访问付费 API。
# 运行（本机已安装 Playwright 的 Python 虚拟环境）：
#   ~/.local/pipx/venvs/playwright/bin/python browser_test.py
import asyncio, json, os, re, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parent
NODE = os.environ.get("NODE", "node")
CHROME = os.environ.get("CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
CHROME_ARGS = ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
VIEW = {"width": 1440, "height": 900}
RESULTS = []
ARTIFACTS = ROOT / "browser-artifacts"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def request_json(port, path, body=None, timeout=120):
    url = "http://127.0.0.1:%d%s" % (port, path)
    data = None
    headers = {}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def api(port, **cmd):
    return request_json(port, "/api", cmd)


def state(port):
    return request_json(port, "/state")


def start_server(demo=False, dbdir=None):
    d = dbdir or tempfile.mkdtemp(prefix="shiguang-bt-")
    port = free_port()
    env = os.environ.copy()
    for k in ("TOWN_DEMO", "TOWN_OFFLINE", "TOWN_DB"):
        env.pop(k, None)
    env.update({"PORT": str(port), "TOWN_BUDGET": "0"})
    if demo:
        env["TOWN_DEMO"] = "1"
    else:
        env["TOWN_OFFLINE"] = "1"
        env["TOWN_DB"] = str(Path(d) / "world.sqlite")
    proc = subprocess.Popen([NODE, "server.mjs"], cwd=str(ROOT), env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(200):
        try:
            status = request_json(port, "/setup/status", timeout=3)
            if status.get("active"):
                return {"proc": proc, "port": port, "dir": d, "demo": demo, "url": "http://127.0.0.1:%d/" % port}
        except Exception:
            pass
        if proc.poll() is not None:
            raise RuntimeError("隔离服务提前退出：%s" % proc.returncode)
        time.sleep(.1)
    proc.kill()
    raise RuntimeError("隔离服务未就绪")


def stop_server(s, keep_dir=False):
    p = s["proc"]
    if p.poll() is None:
        p.terminate()
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill(); p.wait(timeout=5)
    if not keep_dir:
        shutil.rmtree(s["dir"], ignore_errors=True)


def add_case(name, ok, detail, seconds):
    RESULTS.append({"name": name, "ok": bool(ok), "detail": detail, "seconds": round(seconds, 2)})
    print(("通过" if ok else "失败") + " · " + name + " · " + str(detail) + " · %.2fs" % seconds, flush=True)


async def make_page(browser, init_script=None):
    ctx = await browser.new_context(viewport=VIEW)
    if init_script:
        await ctx.add_init_script(init_script)
    page = await ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" and "favicon" not in m.text.lower() else None)
    return ctx, page, errors


async def wait_board(page, timeout=20000):
    end = time.monotonic() + timeout / 1000
    while time.monotonic() < end:
        try:
            if await page.evaluate("document.querySelector('#heading')?.textContent.includes('拾光城动态')"):
                return
        except Exception:
            pass
        await page.wait_for_timeout(100)
    raise TimeoutError("拾光城动态没有加载")


async def scenario_webgl_fallback(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        block = "(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(t, ...a) { return (t === 'webgl2' || t === 'webgl') ? null : o.call(this, t, ...a); }; })()"
        ctx, page, errors = await make_page(browser, block)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        assert await page.locator("#town").count() == 1
        await expect(page.locator("#town")).to_have_attribute("data-renderer", "canvas2d")
        for _ in range(40):
            if await page.evaluate("""() => {
                const canvas = document.querySelector('#town');
                const pen = canvas.getContext('2d');
                return !!pen && pen.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0;
            }"""):
                break
            await page.wait_for_timeout(100)
        else:
            raise AssertionError(f"回退后需要实际绘制 2D 地图：{errors[:3]}")
        assert not [e for e in errors if "pageerror" in e], errors[:1]
        add_case("WebGL 断开回退 2D", True, {"mode": "2D"}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def scenario_rotate_click(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        api(s["port"], op="speed", v=0)
        st = state(s["port"])
        pick = next(p for p in st["people"] if (p.get("activity") or {}).get("type") == "swing")
        await page.evaluate("(id) => window.__town.locate(id)", pick["id"])
        await page.wait_for_timeout(700)
        before = await page.evaluate("(id) => window.__town.screenOf(id)", pick["id"])
        await page.locator("[data-act=rotate]").click()
        await page.wait_for_timeout(450)
        after = await page.evaluate("(id) => window.__town.screenOf(id)", pick["id"])
        assert after and before and (abs(after["x"] - before["x"]) + abs(after["y"] - before["y"])) > 1, "旋转后屏幕坐标应变化"
        xy = await page.evaluate("""(pt) => { const r = document.querySelector('#town').getBoundingClientRect(); return {x: r.left + pt.x, y: r.top + pt.y}; }""", after)
        await page.mouse.click(xy["x"], xy["y"])
        await page.wait_for_timeout(400)
        heading = (await page.locator("#heading").inner_text()).strip()
        assert "居民档案" in heading, "旋转后点选没有打开居民档案：" + heading
        text = await page.locator("#content").inner_text()
        assert pick["name"] in text, "旋转后点中了其他居民"
        await page.locator('#tools [data-page="people"]').click()
        await expect(page.locator("#heading")).to_contain_text("居民名册")
        rect = await page.locator("#town").bounding_box()
        x, y = rect["x"] + rect["width"] / 2, rect["y"] + 12
        await page.mouse.click(x, y)
        await expect(page.locator("#drawer-toggle")).to_have_attribute("aria-expanded", "false")
        await page.mouse.click(xy["x"], xy["y"])
        await expect(page.locator("#drawer-toggle")).to_have_attribute("aria-expanded", "true")
        await expect(page.locator("#heading")).to_contain_text("居民档案")
        await page.locator('#heading [data-act="back"]').click()
        await expect(page.locator("#heading")).to_contain_text("居民名册")

        y = rect["y"] + rect["height"] / 2
        await page.mouse.move(x, y)
        percent = await page.locator("#percent").inner_text()
        await page.mouse.wheel(0, -240)
        await expect(page.locator("#percent")).not_to_have_text(percent)
        async def middle_drag():
            await page.mouse.move(x, y)
            await page.mouse.down(button="middle")
            await page.mouse.move(x + 90, y + 34, steps=4)
            await page.mouse.up(button="middle")
        before_angle = await page.evaluate("window.__town.cinemaState().angle")
        await page.keyboard.down("Shift")
        try:
            await middle_drag()
        finally:
            await page.keyboard.up("Shift")
        assert await page.evaluate("window.__town.cinemaState().angle") != before_angle
        position = "(id) => window.__town.screenOf(id)"
        before_pan = await page.evaluate(position, pick["id"])
        await middle_drag()
        await page.wait_for_timeout(300)
        after_pan = await page.evaluate(position, pick["id"])
        assert abs(before_pan["x"] - after_pan["x"]) > 5, "中键平移应改变地图投影"
        assert not errors, errors
        add_case("旋转 45° 后点选居民", True, {"picked_after_rotation": True, "heading": heading.replace("\n", " ")[:30], "name_in_profile": text.split("\n")[0][:30]}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def wait_state(port, pred, timeout=90, interval=.1):
    end = time.monotonic() + timeout
    last = None
    while time.monotonic() < end:
        last = state(port)
        try:
            if pred(last):
                return last
        except (KeyError, TypeError, IndexError):
            pass
        await asyncio.sleep(interval)
    raise TimeoutError("等待状态超时")


async def scenario_pick_residents(browser):
    t0 = time.monotonic()
    s = start_server()
    ctx = None
    try:
        api(s["port"], op="speed", v=0)
        stop_server(s, keep_dir=True)
        with sqlite3.connect(Path(s["dir"]) / "world.sqlite") as db:
            world = json.loads(db.execute("SELECT data FROM world WHERE id=1").fetchone()[0])
            for p in world["people"]:
                p.update(inside=p["home"] if p["home"] is not None else 0, path=None)
            walker, patient = world["people"][:2]
            walker.update(x=-390, y=220, at=11, inside=None, path=[[-300, 220]], action="在路上步行")
            patient.update(x=360, y=120, at=11, inside=None, action="现场急救 · 发热", emergency=True, ill="发热")
            world["rescue2"].update(x=400, y=120, state="现场救援", path=[], until=world["t"]+4,
                                    job={"id": patient["id"], "x": 360, "y": 120, "at": 11, "t": world["t"]-8},
                                    care={"x": 400, "y": 120, "start": world["t"]-4})
            db.execute("UPDATE world SET data=? WHERE id=1", (json.dumps(world, ensure_ascii=False),))
        s = start_server(dbdir=s["dir"])
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        canvas = page.locator("#town")
        await expect(canvas).to_have_attribute("data-renderer", "three")
        frame = await canvas.bounding_box()
        await page.mouse.click(frame["x"] + frame["width"] / 2, frame["y"] + 12)
        drawer = page.locator("#drawer-toggle")
        profile = page.locator("#content")
        await expect(drawer).to_have_attribute("aria-expanded", "false")
        for p in [walker, patient]:
            pt = await page.evaluate("(id) => window.__town.screenOf(id)", p["id"])
            assert frame["width"] * .15 < pt["x"] < frame["width"] * .7, pt
            await page.mouse.click(frame["x"] + pt["x"], frame["y"] + pt["y"])
            await expect(drawer).to_have_attribute("aria-expanded", "true", timeout=4000)
            await expect(page.locator("#heading")).to_contain_text("居民档案")
            await expect(profile).to_contain_text(p["name"])
            await expect(profile).to_contain_text(p["action"])
            await page.locator('#bar [data-act="filter"][data-v="控制"]').click()
            await expect(profile).to_contain_text("指定行动")
            await drawer.click()
            await expect(drawer).to_have_attribute("aria-expanded", "false")
        await page.evaluate("(id) => window.__town.locate(id)", patient["id"])
        await expect(page.locator("#percent")).to_have_text(re.compile(r"^[2-9]\d\d%$"))
        assert await page.evaluate("window.__town.debug().counts.medics") == 1
        pt = await page.evaluate("(id) => window.__town.screenOf(id)", patient["id"])
        await page.mouse.click(frame["x"] + pt["x"] + 19, frame["y"] + pt["y"] - 25)
        await expect(drawer).to_have_attribute("aria-expanded", "true")
        await expect(profile).to_contain_text(patient["name"])
        assert not errors, errors
        add_case("全景中点选步行及倒地居民", True, {"selected": 2, "control_tabs": 2, "medic": True, "emergency_badge": True}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


def prepare_angler(port):
    api(port, op="speed", v=0)
    st = state(port)
    eligible = [p for p in st["people"] if 18 <= p["age"] < 60 and not p.get("dead") and not p.get("path") and not p.get("duty")
                and p.get("job") not in ("警察", "民警", "消防员", "医生")]
    angler = min(eligible, key=lambda p: (p.get("at") != 7, p["id"]))
    api(port, op="oracle", id=angler["id"], v="你口袋多了500块")
    return angler


def stage_resident(s, resident_id, scene):
    coordinates = subprocess.check_output([NODE, "--input-type=module", "-e", """
        import {buildings, doorPoint} from './public/world.mjs';
        import {lakePier} from './public/geography.mjs';
        console.log(JSON.stringify({cemetery: [10, ...doorPoint(buildings[10])], pier: [7, ...lakePier.land]}));
    """], cwd=ROOT)
    place, x, y = json.loads(coordinates)[scene]
    stop_server(s, keep_dir=True)
    db = sqlite3.connect(Path(s["dir"]) / "world.sqlite")
    try:
        with db:
            world = json.loads(db.execute("SELECT data FROM world WHERE id=1").fetchone()[0])
            resident = world["people"][resident_id]
            resident.update(at=place, dest=place, inside=None, x=x, y=y, path=None, hold=0)
            for old_plan in ("activity", "plan", "order", "journey", "travelMode", "mourning", "forced", "commandTrip"):
                resident.pop(old_plan, None)
            db.execute("UPDATE world SET data=? WHERE id=1", (json.dumps(world, ensure_ascii=False),))
    finally:
        db.close()
    return start_server(dbdir=s["dir"])


async def scenario_elder_visit(browser):
    t0 = time.monotonic()
    s = start_server()
    try:
        port = s["port"]
        st = state(port)
        target = next(p for p in st["people"] if p["age"] < 75 and not p.get("dead"))
        api(port, op="speed", v=0)
        api(port, op="kill", id=target["id"])
        for _ in range(30):
            st = state(port)
            tp = next(p for p in st["people"] if p["id"] == target["id"])
            if tp.get("buried") is not None:
                break
            api(port, op="skip", v=60)
        assert tp.get("buried") is not None, "死者未能安葬"
        elder = next(p for p in st["people"] if p["age"] >= 75 and not p.get("dead") and not p.get("duty"))
        s = stage_resident(s, elder["id"], "cemetery")
        port = s["port"]
        api(port, op="oracle", id=elder["id"], v="你已经恢复健康")
        api(port, op="outing", id=elder["id"], v="visit", to=target["id"])
        api(port, op="speed", v=5)
        st = await wait_state(port, lambda x: (x["people"][elder["id"]].get("activity") or {}).get("phase") == "pray", 20, .05)
        phase = st["people"][elder["id"]]["activity"]["phase"]
        api(port, op="speed", v=0)
        add_case("老人祭拜已故居民", True, {"elder": elder["name"], "target": target["name"], "phase_seen": phase,
                 "note": "安葬后从隔离存档的墓园入口开始祭拜"}, time.monotonic() - t0)
    finally:
        stop_server(s)


async def scenario_storm_fishing(browser):
    t0 = time.monotonic()
    s = start_server()
    try:
        angler = prepare_angler(s["port"])
        s = stage_resident(s, angler["id"], "pier")
        port = s["port"]
        api(port, op="weather", v=0)
        api(port, op="outing", id=angler["id"], v="fish")
        api(port, op="speed", v=10)
        st = await wait_state(port, lambda x: (x["people"][angler["id"]].get("activity") or {}).get("phase") == "wait", 90, .05)
        api(port, op="weather", v=3)
        st = await wait_state(port, lambda x: (x["people"][angler["id"]].get("activity") or {}).get("type") != "fish", 20, .05)
        assert st.get("weather") == 3
        api(port, op="speed", v=0)
        add_case("暴雨中止钓鱼收竿", True, {"angler": angler["name"], "weather": "暴雨"}, time.monotonic() - t0)
    finally:
        stop_server(s)


async def scenario_reload_no_resettle(browser):
    t0 = time.monotonic()
    s = start_server()
    try:
        port = s["port"]
        angler = prepare_angler(port)
        got = 0
        for attempt in range(8):
            s = stage_resident(s, angler["id"], "pier")
            port = s["port"]
            api(port, op="weather", v=0)
            api(port, op="outing", id=angler["id"], v="fish")
            api(port, op="speed", v=5)
            await wait_state(port, lambda x: "catch" in (x["people"][angler["id"]].get("activity") or {}), 20, .05)
            api(port, op="speed", v=0)
            st = state(port)
            p = st["people"][angler["id"]]
            got = p.get("angling", {}).get("count", 0)
            if got > 0:
                break
        assert got > 0, "多次钓鱼仍为空竿，无法验证有结果的结算"
        st = state(port)
        p = st["people"][angler["id"]]
        assert "catch" in (p.get("activity") or {})
        before = {"angling": p.get("angling", {}).get("count", 0), "fish": p.get("bag", {}).get("鲜鱼", 0), "lake": st.get("lake", {}).get("stock"), "t": st["t"]}
        stop_server(s, keep_dir=True)
        s2 = start_server(dbdir=s["dir"])
        try:
            st2 = state(s2["port"])
            p2 = st2["people"][angler["id"]]
            assert "catch" in (p2.get("activity") or {}), "重开存档后 catch 状态丢失"
            assert p2.get("angling", {}).get("count", 0) == before["angling"]
            assert p2.get("bag", {}).get("鲜鱼", 0) == before["fish"]
            assert st2.get("lake", {}).get("stock") == before["lake"]
            api(s2["port"], op="speed", v=10)
            st3 = await wait_state(s2["port"], lambda x: (x["people"][angler["id"]].get("activity") or {}).get("type") != "fish", 30, .05)
            p3 = st3["people"][angler["id"]]
            assert p3.get("angling", {}).get("count", 0) == before["angling"], "读档后再次结算了钓鱼"
            assert p3.get("bag", {}).get("鲜鱼", 0) == before["fish"]
            add_case("读档不重结算", True, {"attempts": attempt + 1, "before": before, "after_restart_count": p3.get("angling", {}).get("count", 0)}, time.monotonic() - t0)
        finally:
            stop_server(s2)
    finally:
        try: stop_server(s, True)
        except Exception: pass
        shutil.rmtree(s["dir"], ignore_errors=True)


async def scenario_full_facility(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    try:
        port = s["port"]
        st = state(port)
        seated = next(p for p in st["people"] if (p.get("activity") or {}).get("type") == "sit")
        api(port, op="speed", v=5)
        st = await wait_state(port, lambda x: (x["people"][seated["id"]].get("activity") or {}).get("phase") == "sit", 15, .05)
        api(port, op="speed", v=0)
        seated = st["people"][seated["id"]]
        queued = next(p for p in st["people"] if p["at"] == 7 and p["id"] != seated["id"] and p["age"] >= 6 and not p.get("path"))
        api(port, op="outing", id=queued["id"], v="sit")
        assert state(port)["people"][queued["id"]]["activity"]["phase"] == "waiting"
        slot = seated["activity"]["slot"]
        api(port, op="speed", v=5)
        st = await wait_state(port, lambda x: (x["people"][queued["id"]].get("activity") or {}).get("phase") == "sit", 15, .05)
        assert st["people"][queued["id"]]["activity"]["slot"] == slot
        api(port, op="speed", v=0)
        add_case("满员设施 FIFO 排队", True, {"seated": seated["name"], "next_seated": queued["name"]}, time.monotonic() - t0)
    finally:
        stop_server(s)


async def scenario_child_growth(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    try:
        port = s["port"]
        api(port, op="speed", v=0)
        api(port, op="agespeed", v=12)
        st = state(port)
        period = 525600 // st["ageSpeed"]
        kids = []
        for p in st["people"]:
            if p.get("dead") or p.get("age", 99) >= 18 or p.get("job") != "学生":
                continue
            delta = period - (st["t"] - p["born"]) % period
            kids.append((delta, p))
        delta, kid = min(kids, key=lambda x: x[0])
        before = kid["age"]
        target = st["t"] + delta
        api(port, op="birthday", id=kid["id"])
        st = state(port)
        now = st["people"][kid["id"]]
        assert st["t"] == target and now["age"] == before + 1, "应精确快进至生日，年龄 +1"
        add_case("儿童成长（生日）", True, {"child": kid["name"], "age": str(before) + "→" + str(now["age"])}, time.monotonic() - t0)
    finally:
        stop_server(s)


async def scenario_isolation(browser):
    t0 = time.monotonic()
    demo = start_server(demo=True)
    normal = start_server()
    try:
        sd = state(demo["port"]); sn = state(normal["port"])
        assert sd.get("demo") is True and not sn.get("demo")
        assert request_json(demo["port"], "/setup/status").get("saved") is False
        assert request_json(normal["port"], "/setup/status").get("saved") is True
        assert os.listdir(demo["dir"]) == [], "试玩不应该写存档文件"
        api(normal["port"], op="weather", v=3)
        assert state(demo["port"]).get("weather") != 3
        add_case("正式存档与试玩隔离", True, {"demo_demo42": sd.get("demo"), "normal_file": "临时 world.sqlite"}, time.monotonic() - t0)
    finally:
        stop_server(demo); stop_server(normal)


async def scenario_life_replay(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        api(s["port"], op="skip", v=1440)
        st = state(s["port"])
        ev = next((e for e in st.get("events", []) if e.get("a") is not None and not st["people"][e["a"]].get("dead")), None)
        pid = ev["a"] if ev else 0
        person = st["people"][pid]
        await page.locator('#tools button[data-page="people"]').click()
        await page.fill("#query", person["name"])
        await page.wait_for_timeout(200)
        await page.locator("#content button.resident").filter(has_text=person["name"]).first.click()
        await page.wait_for_timeout(300)
        await page.locator('#bar button[data-act="filter"][data-v="回放"]').click()
        for _ in range(150):
            await page.wait_for_timeout(100)
            if await page.evaluate("document.querySelector('#content').innerText.includes('人生回放')"):
                break
        else:
            raise TimeoutError("人生回放没有加载")
        before = await page.locator("#content").inner_text()
        assert "已载入" in before and "第 1 / " in before, before[:200]
        await page.locator('button[data-act="replay"][data-v="next"]').click()
        await page.wait_for_timeout(200)
        after = await page.locator("#content").inner_text()
        assert after != before, "下一幕应该切换回放内容"
        await page.locator('button[data-act="replaymode"][data-v="高光"]').click()
        await page.wait_for_timeout(200)
        high = await page.locator("#content").inner_text()
        assert "人生回放" in high
        add_case("人生回放", True, {"person": person["name"], "loaded": "含人生大事过滤与上一幕/下一幕/播放"}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def scenario_cinema_mode(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        await page.locator('button[data-act="cinema"]').click()
        await expect(page.locator("#tracker")).to_contain_text("秒后切镜")
        st = await page.evaluate("window.__town.cinemaState()")
        assert st["active"] is True and st["target"] is not None, st
        tracker = await page.locator("#tracker").inner_text()
        assert "正在拍摄" in tracker and "秒后切镜" in tracker, tracker
        await page.locator("#tracker").click()
        st2 = await page.evaluate("window.__town.cinemaState()")
        assert st2["active"] is False, st2
        assert not errors, errors
        add_case("电影观察模式", True, {"target": st["target"], "reason": st["reason"], "tracker": tracker[:40]}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def scenario_oracle_multistage(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        st0 = state(s["port"])
        pid = 0
        cash0 = st0["people"][pid]["cash"]
        api(s["port"], op="oracle", id=pid, v="你口袋多了500块")
        st1 = state(s["port"])
        assert st1["people"][pid]["cash"] == cash0 + 500, st1["people"][pid]["cash"]
        r1 = st1["people"][pid]["reaction"]["text"]
        assert "那句「" not in r1, r1
        api(s["port"], op="oracle", id=pid, v="你快要死了")
        st2 = state(s["port"])
        assert st2["people"][pid].get("deathAt") is None, "无期限不应设 deathAt"
        r2 = st2["people"][pid]["reaction"]["text"]
        assert "那句「" not in r2, r2
        api(s["port"], op="skip", v=60)
        st3 = state(s["port"])
        assert any(e.get("kind") == "神谕" and "后续" in e.get("msg", "") for e in st3["events"]), "应有后续反应事件"
        assert not errors, errors
        add_case("自然神谕与多阶段反应", True, {"cash_delta": 500, "stage1": r1[:24], "warn": r2[:24]}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def scenario_indoor_and_since(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = page = None
    try:
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        api(s["port"], op="speed", v=0)
        st = state(s["port"])
        res = urllib.request.urlopen(f"http://127.0.0.1:{s['port']}/state?since={st['t']}&ev={st['events'][0]['id'] if st['events'] else ''}", timeout=5)
        cond = json.loads(res.read().decode("utf-8"))
        assert cond.get("unchanged") is True and cond.get("boot"), cond
        # 打开一个有人在内的房间
        home = next((p["inside"] for p in st["people"] if not p.get("dead") and p.get("inside") is not None), 12)
        api(s["port"], op="speed", v=1)
        await page.evaluate(f"window.__town.focus({home})")
        await page.wait_for_timeout(450)
        assert not errors, errors
        add_case("条件轮询与室内寻路视图", True, {"boot": cond.get("boot"), "room": home}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def scenario_city_observation(browser):
    t0 = time.monotonic()
    s = start_server(demo=True)
    ctx = None
    try:
        port = s["port"]
        api(port, op="speed", v=0)
        api(port, op="weather", v=3)
        api(port, op="skip", v=60)
        resident = next(p for p in state(port)["people"] if not p.get("dead") and p["age"] >= 18)
        api(port, op="sick", id=resident["id"])
        st = state(port)
        assert any(resident["id"] in item["people"] for item in st["observation"]["sites"]["就医"])
        assert any("广场路口积水" in ev["msg"] for ev in st["observation"]["events"])
        ctx, page, errors = await make_page(browser)
        await page.goto(s["url"], wait_until="load", timeout=30000)
        await wait_board(page)
        await page.locator("#god").click()
        await page.locator('#content [data-page="observe"]').click()
        await expect(page.locator("#heading")).to_contain_text("城市观察")
        await page.locator('#content [data-act="observe-tab"][data-v="城市健康"]').click()
        await expect(page.locator("#content")).to_contain_text("平均健康")
        await page.locator('#content [data-act="observe-tab"][data-v="模型状态"]').click()
        await expect(page.locator("#content")).to_contain_text("状态思考")
        await page.locator('#content [data-act="observe-tab"][data-v="事件回放"]').click()
        await page.locator('#content [data-act="observe-event"]').filter(has_text="广场路口积水").click()
        await expect(page.locator("#content")).to_contain_text("事件发生")
        await page.locator('#content [data-act="observe-tab"][data-v="居民热点"]').click()
        await page.locator('#content [data-act="observe-group"][data-v="就医"]').click()
        await page.locator(f'#content [data-page="person"][data-id="{resident["id"]}"]').click()
        await expect(page.locator("#heading")).to_contain_text("居民档案")
        await page.locator('#bar [data-act="filter"][data-v="感知"]').click()
        await page.locator("#content").get_by_text("身体感知", exact=True).wait_for()
        senses = await page.locator("#content").inner_text()
        assert "人格倾向" in senses and "健康" in senses, senses[:500]
        assert not errors, errors
        add_case("城市观察与居民感知", True, {"resident": resident["name"], "event": "广场路口积水"}, time.monotonic() - t0)
    finally:
        if ctx: await ctx.close()
        stop_server(s)


async def main():
    t0 = time.monotonic()
    version = "Chrome"
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
        version = getattr(browser, "version", version)
        cases = [("WebGL 断开回退 2D", scenario_webgl_fallback), ("旋转 45° 后点选居民", scenario_rotate_click),
                 ("全景中点选步行及倒地居民", scenario_pick_residents),
                 ("老人祭拜已故居民", scenario_elder_visit), ("暴雨中止钓鱼收竿", scenario_storm_fishing),
                 ("读档不重结算", scenario_reload_no_resettle), ("满员设施 FIFO 排队", scenario_full_facility),
                 ("儿童成长（生日）", scenario_child_growth), ("正式存档与试玩隔离", scenario_isolation), ("人生回放", scenario_life_replay), ("电影观察模式", scenario_cinema_mode), ("自然神谕与多阶段反应", scenario_oracle_multistage), ("条件轮询与室内寻路视图", scenario_indoor_and_since), ("城市观察与居民感知", scenario_city_observation)]
        try:
            for title, fn in cases:
                tc = time.monotonic()
                try:
                    await fn(browser)
                except Exception as e:
                    add_case(title, False, {"exception": type(e).__name__ + ": " + str(e)}, time.monotonic() - tc)
        finally:
            await browser.close()
    report = {"date": time.strftime("%Y-%m-%d %H:%M:%S"), "browser": "Chrome " + str(version) + " (Playwright, headless)",
              "viewport": VIEW, "data": "离线模拟：TOWN_OFFLINE 临时库 / TOWN_DEMO 内存；未使用正式存档或 AI",
              "total_seconds": round(time.monotonic() - t0, 2), "cases": RESULTS}
    Path(os.environ.get("TOWN_BROWSER_REPORT", ROOT / "browser-report.json")).write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({"browser": report["browser"], "total_seconds": report["total_seconds"], "cases": RESULTS}, ensure_ascii=False))
    if not all(r["ok"] for r in RESULTS):
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
