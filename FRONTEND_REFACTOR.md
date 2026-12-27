# 拾光城 3D 前端重构交付（2026-12-26）

> 对应方案：`dsh_frontend_master_plan.md` 六大模块，全部在当前目录落地；未改动 `town.sqlite`（mtime 仍是 17:52，数据保持原样，均在隔离副本/内存世界验证）。

## 改动的核心文件

| 文件 | 内容 |
|---|---|
| `public/geography.mjs` | 单一浮空岛弧线弯路、地标锚点；新增 `lakePier` 湖岸栈桥钓位；站址按零压路/水/楼重新选址；槽位朝向修正为正门朝路；站点坐标迁移 |
| `public/three_landscape.mjs`（新） | **1024×1024 无缝手绘草地贴图**（RepeatWrapping、anisotropy、32×22 平铺）；**3D 矢量弯路 Ribbon**（路缘 .12→人行道 .22→沥青 .32→双黄线/虚线/斑马线 .42）；**CatmullRomCurve3 连续拱桥**（无楼梯/X 穿插、桥腹/护栏/望柱/桥墩/环形桥台广场）；**GLSL 动态水体**（深浅渐变、流动高光、岸边白沫、瀑布）；Instanced 树/花/路灯/信号灯、暖光池；水岸沙地、浮空岩壁 |
| `public/building_engine.mjs` | 21 类 + outdoor 的高精可扩展建筑引擎：4 变体尖顶平房、5 层公寓（单元牌/阳台/空调/水塔）、8 间客房松风酒店、KTV/BAR/LIVE 霓虹、政务厅/法院/公安/消防/医院/学校/监狱/军营/图书馆/银行/诊所… 每栋 ≤3 solid 合并 + 窗户/霓虹/文字牌，平均 6.4 draw call |
| `public/three_actors.mjs`（新） | 分层高精人物（24 发型/职业配饰/老年拐杖/儿童与婴儿车）、动作状态机（走跑/骑车/钓鱼/伐木/采石/急救/跪拜/献花/秋千/踢球/跳舞/打伞等）；轿车/警车/救护车/消防车/货车/公交/出租/自行车；猫狗与动画 |
| `public/three_town.mjs` | 新 3D 主渲染器：相机轨道/阻尼缩放/俯仰旋转/点选、恒速时间戳插值、行人软碰撞网格+建筑外推、车辆右侧车道偏移、按人亮窗、月夜天空/月亮/星空/天气粒子、远景人物 LOD（2 个 InstancedMesh 合批）、阴影随视野收紧、2D 名牌去重、气泡/神谕/状态微标、影院/POV/图层接口 |
| `public/three_landscape` 内嵌 + `three_town` | 公园喷泉/凉亭/秋千/长椅、广场地雕、墓园墓碑/松柏/石墙、南北农场菜垄/谷仓、湖岸钓鱼栈桥、垃圾桶；机场跑道/航站楼/塔台/客机、高铁自适应净空高架/列车、地铁口/到站灯；火灾火焰/烟柱、急救/警情特效、街面垃圾、施工脚手架；宠物、对话气泡 |
| `world_engine.mjs` | 站点坐标迁移 `refreshStationGeo`、新区安全选址、`ensureWorldEngine` 自动修复；新存档默认站址不再压路 |
| `transit.mjs` | 站台接入道路改用最近路网节点（适配曲线路网） |
| `activities.mjs` | 钓鱼钓位改用 `lakePier.spots`（真实栈桥端点），行走/等待/收线逻辑不变 |
| `server.mjs` | 静态白名单加入 `/three_landscape.mjs`、`/three_actors.mjs`（22 个 public mjs 全部在册） |
| `test.mjs` / `test_layout.mjs`（新） | 适配曲线道路断言、湖岸栈桥钓位、新增全量建筑可达/零压路/零压水/零出界验证 |
| `world.mjs` | 多核心地标锚点选址；旧存档 91 个 plots 冲突时**让基础地标让位**，绝不移动玩家地块（按坐标重映射旧 slot） |

## 关键性能与存档兼容

- 全镇总览（1440×900，Chrome headless + Metal GPU，Apple M4）实测 **61 FPS**；近景 240% **61 FPS**。
  - 远景人物 LOD：180 个 14-mesh 高精人物 → 2 个 InstancedMesh（约 2500 draw call → 2）
  - 云朵 96 Mesh → 1 个 InstancedMesh；树/花/路灯/信号灯全部 InstancedMesh；建筑按材质合并
  - 阴影相机跨度随距离收紧（`distance*.58`），主建筑只保留最大 2 个 mesh 投影
- **正式存档只读性**：没有触碰 `town.sqlite` / `-wal` / `-shm`。用**副本**（`/tmp/lumina_formal_copy/world.sqlite`，PORT 18794、TOWN_OFFLINE=1）实际加载验证：
  - 191 人 / 91 个 plots / 146 栋建筑，0 报错；
  - 91 个地块坐标 0 位移；0 个基础建筑压路/压水违规；
  - 旧 `slot` 编号按 (x,y) 自动重映射；旧站点坐标迁移为新的安全站址。
- 新世界回归：`node test.mjs` 38/38 通过；`node test_layout.mjs` 通过：
  - 建筑 55（户外 7，实体 48），全量可达、零压路、零压水、零出界、零重叠，最小路缘净距 38.8。
  - `node --check` 全部根目录 `.mjs` 与 public 22 个 `.mjs` 通过。

## 复跑入口

```sh
node --check server.mjs
node test.mjs
node test_layout.mjs
TOWN_DEMO=1 PORT=18793 TOWN_BUDGET=0 node server.mjs   # 演示/验证均用内存世界，不写正式存档
```
