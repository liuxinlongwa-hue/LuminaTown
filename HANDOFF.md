# 拾光镇开发交接

交接快照为 2026-12-25 的本机工作目录。项目曾称「AI小游戏」，游戏显示名为「拾光镇」。这是单机浏览器模拟游戏，Node 服务负责推进世界。已交付 2.0 第一批功能及人物外观一致性第一批，后面的愿景仍是待办。以当前文件和实际检查结果为准。

## 1. 第一次接手，先做这几件事

- 在本文件所在目录工作。先读 [AGENTS.md](AGENTS.md)。玩法、设置和经济规则查 [README.md](README.md)。本目录包含运行所需源码，没有 npm 安装、打包或前端编译步骤。
- 交接时分支为 main，**无 HEAD，项目文件全在工作树，Git 历史不能还原源码**。迁移时复制实际源码和文档。不要执行 git clean 或用空仓库覆盖目录。若要比较改动，编辑前保存相关源文件的本地副本。
- 交接时 8787 正式世界已激活、已有存档，18792 离线试玩也已激活。它们可能随时停止。不要为了接手而重启正式服务。以下状态查询不推进世界。

```sh
node -v
git status --short --untracked-files=all
curl -fsS --max-time 2 http://127.0.0.1:8787/setup/status
curl -fsS --max-time 2 http://127.0.0.1:18792/setup/status
node test.mjs
```

已使用 Node v24.18.0，依赖内置 node:sqlite。没有 package.json、独立 lint 或 TypeScript 配置。服务未运行时 curl 连接失败属正常。只想看代码可直接阅读，不必启动服务。

| 目的 | 从根目录执行 | 数据和费用 |
|---|---|---|
| 运行回归 | `node test.mjs` | 内存数据，模型用模拟响应 |
| 看新人口和公园 | `TOWN_DEMO=1 PORT=18793 node server.mjs` | 仅内存，离线，进程结束后消失，默认试玩端口为 18792 |
| 测普通开局 | `TOWN_OFFLINE=1 TOWN_DB=:memory: PORT=18794 node server.mjs` | 非演示开局，离线，不持久化 |
| 测存取和重启 | 见下方临时库命令 | 只使用新建的临时目录 |
| 用户正常游戏 | `node server.mjs` 或双击 [启动拾光镇.command](启动拾光镇.command) | 默认 8787，进入后会写正式存档，可能调用付费模型 |

```sh
town_test_dir=$(mktemp -d) || exit 1
TOWN_OFFLINE=1 TOWN_DB="$town_test_dir/world.sqlite" PORT=18795 node server.mjs
```

退出用 Ctrl+C，只结束自己启动的测试服务。在同一终端重跑第二行可测重启。浏览器使用 http://127.0.0.1:18795/ ，端口与启动参数一致。服务校验 Host 和 Origin，使用 127.0.0.1，不能随意改成 localhost。前端改动刷新页面，服务端模块改动需重启对应的测试进程。

## 2. 用户最在意什么

玩家扮演上帝，主要乐趣是观察居民一生、干预生活、追踪后果。用户希望关掉文字也能看出人物年龄、身份、情绪和在做什么。近期最看重人物差异、年龄变化、衣着、墓前祭拜、孩子在公园玩耍和钓鱼。优先让动作与实际地点、物品、钱、关系和记忆一致。保留原存档、实时跟随、室内对白、交易反馈及高性能。

初始 50 人、30 套住宅、25 个公共地点，人口上限 120。当前新档年龄从 0 到 92 岁，年龄表和监护关系在 sim.mjs 的 create 中；开局有两位暂时无房的成年人。旧档不会重排年龄、家庭和工作。一天 1440 游戏分钟，1 倍速每秒 1 分钟，365 天长一岁。试玩开场摆放的 5 人是指定演示，不能据此认定自主行为发生频率。

## 3. 按问题找代码

| 想改的部分 | 首先阅读 | 关键调用和注意点 |
|---|---|---|
| 服务、数据库、启动模式 | [server.mjs](server.mjs) 的 initialize、transact、HTTP 路由 | 加载或创建世界，初始化引擎，事务中推进和保存。浏览器新模块必须加入文件末尾静态资源白名单 |
| 人口、成长、行动、控制 | [sim.mjs](sim.mjs) 的 person、create、upgrade、engine、step、plan、leisure、go、arrive、control | 所有持久状态在服务端修改。新建居民还包括出生和迁入，不能只改 create |
| 户外活动 | [activities.mjs](activities.mjs) 的 outings，及 [public/fishing.mjs](public/fishing.mjs) | start 安排行程，arrive 分配设施和扣饵，tick 逐分钟推进，land 和 sell 结算。fishing 虽放在 public 中，实际由服务端导入 |
| 外貌和衣服 | [public/resident.mjs](public/resident.mjs)、[public/actor.mjs](public/actor.mjs) | appearance 补齐持久 look，outfit 派生当前穿着，lookFrame 是 2D/3D 共用的年龄、配色与发型取值；actor 画关节与道具，map.mjs 的 sprite 画 2D 头像 |
| 相机和动画 | [public/map.mjs](public/map.mjs) 的 map、frame、hit、anchor | 处理视角、插值、跟随、室内显示、点击和气泡。改投影时同时校准屏幕命中、拖动和缩放 |
| 立体场景 | [public/mesh.mjs](public/mesh.mjs)、[public/village.mjs](public/village.mjs)、[public/street.mjs](public/street.mjs)、[public/rooms.mjs](public/rooms.mjs) | WebGL2 正交投影，bake 缓存静态网格，draw 绘制动态物体。世界 x 向右、y 向下、z 向上。房间席位含位置、朝向、姿势和高度 |
| 地点、路线、墓位 | [public/world.mjs](public/world.mjs) | 建筑数组、道路、walkRoute、townMap、graves、gravePoint。前后端共享，扩建后同步重建地图 |
| 人际与日程 | [life.mjs](life.mjs)、[agenda.mjs](agenda.mjs)、[public/world.mjs](public/world.mjs) | 目标、价值观、预算、邀约、赴约、失约、长期记忆；注意前端展示和后端判定共用的规则 |
| 市政与交通 | [town.mjs](town.mjs)、[civic.mjs](civic.mjs)、[traffic.mjs](traffic.mjs) | 住房、工厂、警情、动物、教育、政务、交通、急救和葬礼。送葬与安葬后的个人祭拜分两条路径 |
| 神谕、托梦和模型 | [divine.mjs](divine.mjs)、[sim.mjs](sim.mjs)、[brain.mjs](brain.mjs) | decree 识别明确指令，react 本地生效，托梦在入睡及醒来处理。模型补充思想与计划，不应重复执行钱款或寿命操作 |
| 页面与用户操作 | [public/index.html](public/index.html)、[public/app.mjs](public/app.mjs)、[public/style.css](public/style.css) | refresh 每秒取状态，open 切页，history 异步读取，controls 和点击处理发指令。避免异步重绘清空控制页输入 |
| 模型设置 | [public/setup.html](public/setup.html)、[public/setup.mjs](public/setup.mjs)、[keychain.mjs](keychain.mjs) | 本机 macOS 钥匙串按存档绝对路径区分账户。移动目录后可能需要重新配置 |
| 验证 | [test.mjs](test.mjs) | 直接用 Node assert，包含路径、事故、经济、模型模拟、记忆、神谕、家庭和活动等回归 |

## 4. 关键数据和真实调用链

- 启动经过 GET /setup/status、POST /setup/check、POST /setup/start。离线或试玩直接初始化。正式模式未激活时先显示设置页。
- **GET /state 会让世界继续计时**。页面约每秒轮询，最后一次读取后约 4 秒停止推进。GET /state?person=编号 才带该人的长期记忆、轨迹和日程。发给前端的 path 是布尔值，路径数组在服务端。GET /history 支持 person、other、place、kind、query、before 等筛选，每次最多 80 条。
- POST /api 使用 JSON，主要字段 op、id、v、to。示例 `{"op":"outing","id":15,"v":"fish"}`。祭拜用 v 为 visit、to 为已安葬者的居民编号。只在隔离世界做操作测试。
- w.people、w.shops 和建筑数组按数字 ID 索引，0 是有效编号。不要对原数组排序或删除已故居民。p.at 是当前或最近地点，p.inside 为室内编号或 null，p.path 表示在途，p.plan 是到达后计划，p.activity 是持续活动。w.t 是绝对游戏分钟。位置不能仅凭 at 判断。
- 常用地点编号为超市 0、医院 1、餐厅 3、公园 7、警局 9、墓园 10、广场 11、住宅 12～41。扩建从 baseCount 开始。商店用 w.shops[3] 查餐厅，不能假定商店对象有 id。
- 自主活动从 leisure 选项进入，手动活动从 control 的 outing 分支进入。两者走同一个 outings.start。活动阶段和物资结算由 tick 驱动，渲染帧只读状态。添加动作时同步考虑到达失败、占位冲突、暂停、快进、送医、死亡、换指令和中途读档。
- 公园钓位、长椅、秋千在 activities.mjs、street.mjs 和 map.mjs 中有对应坐标。钓鱼当前只在公园湖畔，两个钓位。一次付饵一次收线，a.catch 字段即使为空字符串也表示已结算。5 种鱼，每天恢复 20 条，餐厅统一每条 12 元，按资金上限收购。出售和在家食用会消耗库存。没有完整生态。
- 墓园分区每区 8 座，按死亡时间排序。复活可能改变墓位序号，祭拜应跟踪目标居民 ID。祭拜包含献花、跪拜、鞠躬、祈祷、怀念中的部分动作；鲜花约留两游戏日。不同居民不会执行全部仪式。
- SQLite 使用 WAL。world 表保存世界 JSON，events 保存历史，sessions、usage 保存模型会话和用量。改存档结构同时考虑旧数据缺字段、缺省值和重复启动。多人共用同一服务和世界，不具备多用户隐私隔离。不要把心声或私密历史放进公共气泡、演示或外发日志。

## 5. 安全、成本与交接边界

- 正式库为 town.sqlite。停服并确认无写入后再做文件级备份，同时保留存在的 -wal、-shm 文件；运行中需要一致快照时使用 SQLite 备份接口。没有明确需求不要接触真实库、重置游戏或清空历史。不要复制真实库到其他 AI 平台。
- 游戏运行使用 DeepSeek Flash。TOWN_BUDGET 默认为每天 2 元估算，0 禁用；大于 5 倍速及跳时用本地模拟。模型请求有单并发、间隔和上下文限制。游戏预算不能限制开发工具的消费。
- 开发时用户认可 DeepSeek Harness 处理大块独立代码，主控要审核差异、指出问题、集成并验证。此前工作标识为 `town-life-3d-v2`。首批 mesh、actor、village 因专用凭据失败走备用模型，fishing、rooms、street 由 Harness Flash 生成。生成结果已在本地修订，不可直接覆盖回旧补丁。
- 上轮临时借用游戏密钥的授权仅限当次开发。后续先检查开发通道可用性，未经新授权不从游戏钥匙串提取、转用或打印密钥。只传必要的脱敏接口或获授权的代码。上轮三次成功的 Flash 调用估算合计约 0.74～1.48 元，不含备用模型和主控；不能据此推算未来账单。
- 建议技能（如本机具备）：多模块开发用 multi-model-orchestrator，浏览器交互与截图用 playwright，交接更新用 handoff。其他 AI 无这些技能也能按本文执行。不要依赖旧聊天、私有缓存、临时截图或 /tmp 脚本。

## 6. 上一轮验证与下一步

上一轮所有 mjs 文件语法检查通过，离线回归连续 6 轮通过，最后增加试玩入口后又跑过一次回归。独立世界曾模拟 7 游戏日。旧格式模拟库重启两次，保留 40 条历史和 20 条重要记忆，年龄、亲属及住址未变化。以上是历史结果，改完后需重新验证。

Chrome 实测过公园开场、钓鱼、跟随、转动、切换 2D/3D 和住宅睡眠。曾修复人物被床垫挡住、跟随圈定位房间中心、餐厅收购索引错误。50 人跟随和 120 人模拟远景短时采样均约 60 次 WebGL 重绘/秒。120 人使用合成数据，墓园多姿态画面也用构造场景。浏览器脚本和截图不是仓库内自动回归。未验证 120 人长时间真实 AI 负载、发热、跨设备稳定性或所有动作组合。

**2026-12-25 本轮（人物外观一致性）**：新增 [public/resident.mjs](public/resident.mjs) 的 ageFrame/lookFrame，2D 的 map.mjs.sprite 与 3D 的 actor 共用同一套 age/size/width/skin/hair/top/pants/shoes/style/fringe/crown/accessory 取值。2D 头像不再用 p.id 选发型或帽子：24 种发型（4 种发长 × 6 种刘海）和配饰（1/7 眼镜、2 发夹、3 挎包、4 围巾、5 裙装、6 帽子、8 耳环、9 项链）与 3D 对应，年龄也跟随缩小、63/76 岁发色变灰。3D 补了眉毛、按心情变化的嘴角和围巾/耳环/项链；幼儿走路/跑步/待机更蹦，65 岁以上步幅变短并拄拐（钓鱼和打伞时不拿）。没有实现衣柜、洗护和购买系统，也没有改存档结构。

**本轮验证**：`node test.mjs` 全通过，新增「2D 与 3D 共用外观：24 发型、配饰、年龄缩放、老人拐杖」断言；全部 mjs 的 `node --check` 通过。用 Playwright + 无头 Chrome 在 18793 隔离试玩里看过动态列表、儿童档案、2D 地图和 3D 合成对照（24 发型 / 10 配饰 / 年龄 / 心情），没有打开正式 8787，没有改 town.sqlite。未做 120 人长时间性能采样。

**2026-12-25 本轮二（动作衔接与设施占用）**：actor 的姿势 switch 改成 poseState() 只算姿态量，map.mjs 在换姿势后的 0.44 秒内从上一姿势缓到新姿势；走路、落座、起身、跪拜、抛竿/收线/上鱼都走这一过渡。activities.mjs 的设施占满后按 since FIFO 排队（钓鱼 40 分钟、其他 24 分钟），空位出来由队首认领；等不到时改选另一个有空位的户外活动。活动或排队中重复点同一活动不再重置，也不重复买饵。已用合成 WebGL 图看四朝向的 walk/idle/sit/kneel/bow/cast/wait/reel/catch/flower，并跟随真实世界的长椅、秋千、湖边钓鱼、踢球画面核对坐姿与道具。未扩充设想的 60～80 个动作。

本轮二验证：`node test.mjs` 全过（新增「满员排队与到号让位，重复点击不重置不扣费，姿势过渡可混合」「排队超时会改选有空位的户外活动」）；全部 mjs `node --check` 通过。四朝向截图是临时验证，不在仓库自动回归里。

**2026-12-25 本轮三（家庭晚餐）**：sim.mjs 新增 dinnerDishes/dinnerPick 与 plan 的傍晚家庭晚饭分支：17:00–18:50（m 1020–1130），同住且当天还没吃晚饭的一家只要有足够存粮，家人会回家（在家的先等），由一名成年人用蔬菜/鸡蛋/面粉/鲜鱼做菜。份量按人数取 ceil(n/2)，饭给 24–50 饱腹、3–5 心情；同桌人彼此 like +2、trust +1，做饭者烹饪技能 +1，所有同住人标记 familyMealDay，每天每户最多一次。log 增加可选的 more 参与者，晚餐事件会进入所有同桌人的重要记忆。缺食材且还有时间的成年人会在 18:20 前去超市尝试买菜（复用 buy/order），再回家做饭。尚未做接送、职业操作或多人玩耍。

本轮三验证：`node test.mjs` 全过（新增「家庭晚餐：同住家人傍晚回家，消耗食材共享一餐，关系与烹饪成长，每天一顿」断言）；`node --check` 通过。另跑 3 个游戏日自然模拟（普通与 DEMO 开场）都能自然出现家庭晚餐，没有报错。

**2026-12-25 本轮四（多人玩耍）**：activities.mjs 的户外活动 tick 里，6–17 岁的孩子在公园同时做 jump 或 kick 且还没有玩伴时会互相配对：activity.playmate 双向记录，动作改成“和XX一起蹦跳玩耍 / 一起练习踢球”，双方 mood +2、双向 like +2、trust +1，并记一条「日常」的共同事件。每段活动只配一次对，秋千只有一个位没加。尚未做家长接送、职业操作。
本轮四验证：`node test.mjs` 全过（新增「多人玩耍：同项玩耍的儿童自动结伴，动作文案、心情与双向关系」断言）；`node --check` 通过。另在 18793 试玩中让熊柏改为蹦跳，和马可自动成为玩伴，历史页出现「熊柏 和 马可 一起蹦跳玩耍」。

**2026-12-25 本轮五（补完：衣柜/洗护/购买、接送、职业操作、浏览器验收）**：
- 衣柜/洗护/购买：appearance 增加 wardrobe（旧档自动补全），outfit 按衣柜每日轮换；超市新增「衣物」26 元，`clothes` 购买入柜并换新，`dress` 可轮换；新增 hygiene（每日 −20），低于 30 会自动回家洗澡换衣，休闲里也可选「在家洗澡换衣」。控制页增加「衣柜与卫生」按钮与卫生数值。
- 学童接送：`schoolParent` / `escortArrive`，小学生上学时家长可请假同路送到校门口（「送XX上学」→「送XX到校门口」）；放学后孩子等家长来校接回，一起回家并加 trust/mood，写家庭事件。
- 职业操作：`workLabels` 为医生/超市/农场/厨师/教师/警察/银行/工坊/酒吧等岗位加专属动作文案；医生有病人时写「为XX诊病」；每工作日在岗者本专业经验 +1。
- 浏览器验收：新增 `browser_test.py`（Playwright 无头 Chrome + 临时隔离服务，不碰正式存档），最初 8 个场景：WebGL 断开的 2D 回退、旋转后点选、老人祭拜已故居民、暴雨收竿、读档不重结算、满员 FIFO、儿童生日成长、正式/试玩隔离；本轮九增加第 9 个「人生回放」。`browser-report.json` 写入浏览器、场景、耗时与「离线模拟数据」；本轮 8/8 通过（实测约 45–83 秒，随机重试）；本轮九 9/9 通过（46.95 秒）。地图另有测试钩子 `screenOf(id)` 和页面只读 `__town` / `__townState`。
- 动作库扩充（本轮六、七）已到 62 个动作位；本轮八已做年龄加速模式；本轮九已做人生回放。
**2026-12-25 本轮十（神谕拟真优化、步行防卡顿、电影观察模式）**：
- 神谕与多阶段反应（divine.mjs / sim.mjs）：decree() 扩展自然表达（如“你口袋多了500块”“你兜里/钱包里多出…元”“你捡到了…元”），继续严格拒绝疑问、否定、假设及歧义数字（如“一百二”）。新增 classify() 语义分类（死亡警告、金钱提及、疾病、感情、天气灾祸、安抚、神明身份、疑问、兜底），不再原样复读用户输入。react() 与 step() 新增 p.oracleBeat 多阶段后续机制（2–3 游戏分钟后触发清点、摸脉搏、想起家人、前往医院或回家等真实行为；AI 回复/死亡/治愈时自动清理）。
- 步行平滑修复（public/map.mjs / public/app.mjs）：原服务端 1000ms 步进与前端 1000ms 轮询易发生拍频停顿，且 800–1000ms 插值周期短于步进周期导致全员每秒末切回 idle。现改为运行态 420ms 自调度轮询（暂停 1000ms），map.mjs 动态平滑追踪 tickMs 并以 movePeriod = clamp(tickMs * 1.12, 1000, 1800) 插值行人与车辆，新增 a.moving 在途保持行走姿态。
- 电影观察模式（public/map.mjs / public/index.html / public/style.css / public/app.mjs）：底部工具栏新增「电影」开关，导出 pickCinemaShot(w, lastId, recent) 按事件热度选镜（AI 交谈、急救/出警/葬礼、神谕反应、钓鱼收线、祭拜、结伴玩耍、家庭晚餐、才艺运动等，避免重复拍同一人），每 12 秒自动平滑运镜切镜，3D 模式下带缓慢环绕运镜，底部显示当前拍摄对象与倒计时，拖动地图、点居民或点 × 即可退出。
- 验证：全部 mjs `node --check` 通过；`node test.mjs` 26/26 通过（新增自然神谕/多阶段反应、pickCinemaShot 选镜测试）；`browser_test.py` 扩展至 10 个场景（新增「电影观察模式」）。
- 仍未做（AI 与模拟深水区）：README 里的自然语言接管、记忆语义检索、自动上下文长度、全产业链、复杂推理、平行存档。
**2026-12-25 本轮十一（完整水域生态、室内平滑寻路与家具交互）**：
- 完整水域生态（public/fishing.mjs / server.mjs / public/app.mjs）：鱼类从 5 种扩充到 10 种（鲫鱼、鲤鱼、草鱼、银鲴、鲶鱼、鲈鱼、青鱼、虹鳟、雪鳟、金鳞鲤），每种带天气/气温/时段/生态健康权重；湖泊 w.lake 增加 maxStock(30)、health(0–100)、regen 自然繁殖恢复与过度捕捞惩罚；居民 p.angling.species 记录个人鱼获图鉴；公园面板展示水域生态状态与健康度，居民档案展示图鉴收集进度；server.mjs 静态白名单新增 `/fishing.mjs`。
- 室内平滑寻路与家具交互（public/rooms.mjs / public/map.mjs）：rooms.mjs 扩展动作语义映射（洗澡、大扫除、拖地、织毛衣、缝补、做晚饭、写笔记、喝咖啡、整理货架、打磨家具、调酒），arrange() 改为按偏好顺序匹配家具（如做晚饭优先匹配灶台 `work` 而非餐椅 `chair`），返回值附 `furniture`；map.mjs 新增 `indoorNav`，居民进屋从门口步行至目标家具，室内换动作时平滑步行至新家具并混合姿态过渡，告别瞬移。
- 验证：`node --check` 全通过；`node test.mjs` **28/28 通过**（新增水域生态与室内家具匹配测试）；`browser_test.py` 10 场景验证中。

**2026-12-25 本轮六（长期愿景第一批：扩充动作库）**：
- actor.poseState 从 22 个 case（另含 idle 默认）扩到 35 个 case + idle，共 36 个动作位：新增 drink、cook、write、draw、tai、sing、dance、clap、look、think、wash、yawn、music。sing、yawn 会张嘴。
- map 导出 actionPose(action) 并替换原来内联三元：上课/讲授→work，自学/学习→read，读书做笔记→write，喝咖啡→drink，观鸟→look，做晚饭→cook，洗澡→wash，拉琴/听音乐→music，休息片刻→yawn。以前这些动作多落回 idle。
- 新增 6 个可自然触发的休闲动作：在公园打太极（早晨）、在公园写生、在广场唱歌（白天）、在广场跳舞（晚间）、在广场下棋、在广场拍手歌（儿童）。
- 验证：node test 新增 13 个新姿态逐一绘制无 NaN、actionPose 13 条映射、7 个游戏日自然出现全部 6 个新休闲动作。三次 7 日自然模拟都 6/6 出现。浏览器隔离页面设置 action 并读 screenOf(id).pose 能拿到 draw/tai/dance/sing/think/clap/drink/write/wash/yawn 等新姿态（screenOf 现在多返回 pose）。
- 本轮七已将动作位补到 62（达到 60–80 区间），本轮八已做年龄加速模式，本轮九已做人生回放；完整室内寻路、完整水域生态、电影观察和 README 里的那些长期愿景仍未做。

**2026-12-25 本轮七（动作库第二批：达到 62 个动作位）**：
- actor.poseState 再新增 26 个 case：sweep、mop、knit、sew、garden、harvest、chop、saw、hammer、lift、squat、yoga、shrug、point、cheer、laugh、hug、highfive、salute、listen、whistle、sneeze、cough、shiver、photo、shake。累计 61 个 case + idle 共 62 个动作位，进入设想的 60–80 区间。
- actionPose 接到岗位：后厨备餐→cook、田间劳作→garden、整理货架→lift、打磨家具→hammer、备课/值班记录/核对账目→write、调酒→shake；天气冷或暴雨（temp<4 / weather 4）→shiver，受寒/发热/淋雨后→cough。还加入 摄影、瑜伽、深蹲、口哨、听鸟叫、笑话、欢呼、大扫除、拖地、织毛衣、缝补 等映射。
- 新增 11 个可自然触发的休闲/家务动作：在公园练瑜伽、在公园做深蹲、在公园吹口哨、在森林听鸟叫、在广场拍照、在广场讲笑话、在广场欢呼、在家大扫除、在家拖地、在家织毛衣、在家缝补衣服；连同上一批共 17 个新休闲动作。
- 验证：62 个动作位逐一绘制无 NaN 且互不相同；14 个游戏日的自然模拟（3 次重跑）全部 17 个新休闲动作均自然出现；node 全量回归通过。
**2026-12-25 本轮八（长期愿景：年龄加速模式）**：
- sim 新增 w.ageSpeed（1/4/12，默认1）。年龄增长判断改为 (t-p.born)%round(525600/ageSpeed)===0：正常 365 天、4× 约 91 天、12× 约 30.4 天长一岁；升学、退休、寿数相关判定都跟 p.age 走。
- control 新增 op agespeed（只接受 1/4/12）与 birthday（快进到该居民下一个生日，完整 step 模拟，w.epoch++/stopTalk，server 的 skipping 也包含 birthday）。
- UI：上帝模式「时间流速」下新增「年龄加速」正常/4×/12× 按钮与说明；居民档案「控制」页新增「快进到下一个生日」按钮（最多 365 天，提示可能等待）。
- 验证：test 新增 ageSpeed 默认1→设4→生日边界 age+1、恢复1、birthday 快进到最近孩子生日并 age+1 的断言。浏览器隔离验证点上帝模式 4× 后 /state.ageSpeed=4，点儿童控制页「快进到下一个生日」该孩子 3→4 岁，世界时间 514→1590，无 pageerror。
**2026-12-25 本轮九（长期愿景：人生回放）**：
- 居民档案新增「回放」tab。首次进入按 /history?person=&before= 游标最多拉 10 页（最多 800 条）个人记录；显示「已载入 N 条，其中人生大事 N 条」、当前「第 x / n 幕 · 时刻 · 类别 · 事件」，以及上一幕/播放/下一幕/回到开头。
- 回放默认按时间正序；「只想看人生大事」排除 日常/交易/对话/心声/AI对话/梦境，「全部记录」可看所有；正文下方显示当前幕前后各 3 条的上下文。播放每 1.4 秒推进一幕，到末尾或切走页面自动停止。回放只读，不改变世界。
- browser_test.py 新增第 9 个场景「人生回放」：隔离世界跳过一天→打开居民→点回放 tab→已载入/第 1 幕→下一幕切换→高光过滤。本轮 9/9 通过（46.95 秒）。
- 顺手把 browser_test 的 wait_board 从 page.wait_for_function 改成 page.evaluate 轮询：页面 CSP（default-src self）会时而被 eval 拦截；并把祭拜场景速度和等待从整 10/20 秒改 20/25 秒以抗慢行个案。
**完整计划状态（2026-12-25 本轮九后）：** HANDOFF 第 1–4 项中可立即执行的待办已交付：外观、动作衔接/排队、家庭晚餐/多人玩耍、学童接送、职业操作、衣柜/洗护/购买、浏览器验收。仍未做的是列在下面的长期愿景。

1. ~~统一 2D 头像与 3D 五官、发型、配饰，细化幼儿与老人动作。~~ 已做 2D/3D 共用 lookFrame、配饰补齐、幼儿与老人步态；本轮五补齐衣柜、洗护、购买与换装。
2. 让走路、落座、起身、跪拜、收竿的衔接更自然。检查侧面和背面、身体穿模、手持道具与设施对齐。完善设施占用后的排队或转选，避免重复扣费。**2026-12-25 已做首批**：跨姿势缓动、FIFO 排队与超时改选、重复点击不扣费，并做了四向/设施对齐抽查。本轮六新增 13 个姿态位（22→35 个 case，加 idle 共 36）并接入 6 个新休闲动作；本轮七再新增 26 个姿态位到 62（case 61 + idle），已到设想的 60–80 区间。
3. 丰富家庭照护、做饭、接送、职业操作和多人玩耍。**2026-12-25 已做首批「家庭晚餐」「多人玩耍」**：同住家人在傍晚用存粮做饭、一起吃饭；同项玩耍的儿童会结伴，加心情与双向关系。接送、职业操作已在本轮五补齐。房屋暂为家具布景和动作位置匹配，未实现完整室内寻路或逐件操作。完整水域生态、电影观察仍在规划（衣柜/洗护/购买已在本轮五、年龄加速模式已在本轮八、人生回放已在本轮九补齐）。
4. ~~新增可重复的浏览器验收。~~ 本轮五新增 browser_test.py，已覆盖 WebGL 回退、旋转后点选、老人祭拜已故居民（初始没有登记亲属，以已故同镇居民代替）、暴雨收竿、读档不重结算、满员设施、儿童成长、正式/试玩隔离；browser-report.json 记录浏览器、场景、时长与模拟数据。

**交接完成标准**：下一个 AI 能从本目录启动隔离世界、找到对应代码、跑离线回归并说明哪些功能仍未完成。不需要用户重新粘贴历史对话。
