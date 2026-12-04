# Paper Racer · 折纸风格 Web 赛车游戏 —— 开发任务书

> 本文档是交给执行 Agent 的**唯一入口**。请完整读完再动手。
> 目标：在空目录中从零构建一个可直接 `npm run dev` 运行的 three.js 网页赛车游戏。

---

## 0. TL;DR（30 秒版）

用 **Vite + TypeScript + three.js** 做一款低多边形、折纸/纸艺美术风格的赛车游戏：

1. **两种视角**：第三人称追尾（默认，摄像机在车尾后上方）⇄ 第一人称座舱。`C` 键 / UI 按钮切换，带过渡动画。
   （先做第三视角；第一视角是 M4 的交付项。若时间紧张，第一视角可以在 M1 之后任一时间点插入，但**不允许砍掉**。）
2. **操作方式：键盘（默认，开箱即玩）** ⇄ **摄像头手势方向盘（可选增强）** ⇄ 触屏。
   - 键盘必须完整实现**加速 / 滑行减速 / 刹车 / 倒车 / 转向 / 手刹**，不是只有转弯。
   - 手势：MediaPipe Hands（`@mediapipe/tasks-vision`）从 webcam 识别双手，用双手连线角度映射成方向盘转角；屏幕左下角有会跟着转的方向盘控件。
   - 摄像头手势**默认关闭**，需在 UI 中显式开启；任何时刻键盘都能接管。
3. **账号系统**（localStorage）：昵称登录 → 选车 → 选赛道。
4. **教学关卡（Driving School）**：独立开放赛道 + 8 个引导站点，首次进入时推荐；**同时作为开发期的固定测试场景**（`?scene=tutorial` 直达、`&step=N` 跳站、`F2` 看判定量）。见 7.7。
5. **3–4 台车**（不同数值），**3 条竞赛赛道**（程序化生成，带**随机障碍物**，种子可控）。
6. **美术**：折纸风 —— 平直着色（flat shading）、纸色配色、程序化纸张纹理、深色折痕描边。**不要引入任何外部图片/模型资源。**
7. 全部资产**程序化生成**（代码造几何体 / 运行时生成贴图 / WebAudio 合成音效）。

---

## 1. 已探明的环境事实（不要重复探测）

| 项 | 值 |
|---|---|
| 工作目录 | `C:\Users\dykua\Work@SYSU\教学\人工智能导论\Assets\game\paper-racer`（已创建，**当前只有本文件 `TASK.md`**，工程从零开始） |
| 操作系统 | Windows |
| Node / npm | v26.13.0 / 11.20.0 |
| Git | **当前不是 git 仓库**（除非用户要求，不要 `git init`） |
| Blender | ❌ **未安装**（已搜索 Program Files / Program Files (x86) / LOCALAPPDATA\Programs / D:） |
| 网络 | ✅ 可用（npm registry 与 Google 模型 CDN 均已验证可达） |
| 可安装版本（已验证存在） | `three@0.187.0`、`vite@8.4.0`、`@mediapipe/tasks-vision@1.2.3` |
| 手势模型 | `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`（HTTP 200，7.8 MB） |

**关于 Blender：** 本机没有 Blender，且美术风格（低多边形折纸）用代码即可做出同等甚至更好的效果。
→ **主路径 = 纯程序化几何**，不要因为"没有 Blender"而卡住，也不要去安装 Blender。
→ 若执行环境**确实**有 `blender` 可执行文件，才可选用第 11 节的**可选** GLB 流程。默认不做。

---

## 2. 技术栈与初始化命令

```bash
npm init -y
npm i three@0.187.0 @mediapipe/tasks-vision@1.2.3
npm i -D vite@8 typescript vitest @types/three
```

`package.json` 的 scripts：

```json
{
  "scripts": {
    "postinstall": "node scripts/setup-assets.mjs",
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run"
  }
}
```

要点：
- 用**原生 ES 模块 + TypeScript**，不引入前端框架（不装 React/Vue），UI 用 DOM + CSS。
- three.js 的附加模块从 `three/addons/...` 导入（如 `three/addons/utils/BufferGeometryUtils.js`）。
- `tsconfig.json`：`"strict": true`，但允许在 MediaPipe 边界上用 `any`；`"moduleResolution": "bundler"`，`"target": "ES2022"`。
- 不要引入物理引擎（cannon/rapier）；用下面的**街机运动学模型**，可控、可测、够用。

`scripts/setup-assets.mjs`（`postinstall` 钩子）负责：
1. 若 `public/models/hand_landmarker.task` 不存在 → 从上面的 CDN URL 下载（`fetch` + `fs.writeFile`，失败时 console.warn 但不使安装失败）。
2. 把 `node_modules/@mediapipe/tasks-vision/wasm/` **整个目录复制**到 `public/wasm/`（MediaPipe 需要本地 wasm）。

---

## 3. 目录结构（请严格遵循）

```
paper-racer/
├─ index.html
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
├─ README.md
├─ TASK.md                      ← 本文件
├─ scripts/setup-assets.mjs
├─ public/
│  ├─ models/hand_landmarker.task
│  └─ wasm/                     ← 由 setup 脚本复制
├─ src/
│  ├─ main.ts                   ← 入口：创建 Game、挂 RAF 循环
│  ├─ game/
│  │  ├─ Game.ts                ← 状态机 + 主循环 + 场景装配
│  │  ├─ RaceSession.ts         ← 圈数/检查点/计时/结果（仅竞赛赛道）
│  │  ├─ TutorialDirector.ts    ← 教学关卡站点推进 + UI 通知
│  │  └─ Settings.ts            ← 设置（持久化到 localStorage）
│  ├─ input/
│  │  ├─ InputManager.ts        ← 汇总各种输入源 → 统一的 ControlState
│  │  ├─ KeyboardSource.ts
│  │  ├─ TouchSource.ts         ← 屏幕方向盘拖拽 + 触屏踏板
│  │  ├─ HandSource.ts          ← MediaPipe 摄像头手势
│  │  ├─ steeringMath.ts        ← 纯函数：角度解算/去抖/解缠/标定（必须可单测）
│  │  └─ OneEuroFilter.ts
│  ├─ world/
│  │  ├─ TrackBuilder.ts        ← 样条 → 路面 ribbon + 护栏 + 起点线
│  │  ├─ TrackData.ts           ← 3 条赛道 + 教学关卡的控制点/宽度/主题
│  │  ├─ TutorialData.ts        ← 教学站点表（位置/触发区/判定阈值/提示文案）
│  │  ├─ Obstacles.ts           ← 种子随机障碍物布点
│  │  ├─ Scenery.ts             ← 折纸树/山/旗帜（InstancedMesh）
│  │  ├─ Sky.ts                 ← 纸感渐变天空 + 雾
│  │  └─ colliders.ts           ← 圆-圆碰撞求解（纯函数，可单测）
│  ├─ vehicle/
│  │  ├─ Vehicle.ts             ← 街机物理（纯计算，可单测）
│  │  ├─ CarModel.ts            ← 程序化折纸风车身建模
│  │  └─ carData.ts             ← 车辆数值表
│  ├─ render/
│  │  ├─ Renderer.ts
│  │  ├─ CameraRig.ts           ← 追尾 / 第一人称 / 平滑过渡
│  │  └─ materials.ts           ← 纸张材质工厂 + 程序化纹理
│  ├─ ui/
│  │  ├─ screens.ts             ← 登录 / 车库 / 选赛道 / 结算 等 DOM 页面
│  │  ├─ HUD.ts                 ← 速度/圈数/计时/小地图
│  │  ├─ WheelWidget.ts         ← 虚拟方向盘控件
│  │  └─ styles.css
│  └─ audio/AudioEngine.ts      ← WebAudio 合成音效（可选，M5）
└─ tests/                       ← vitest
   ├─ steeringMath.test.ts
   ├─ track.test.ts
   ├─ lapLogic.test.ts
   ├─ physics.test.ts
   ├─ obstacles.test.ts
   ├─ keyboard.test.ts
   └─ tutorial.test.ts
```

---

## 4. 游戏状态机

```
BOOT → LOGIN(含操作方式选择) → GARAGE(选车) → TRACK_SELECT(选赛道) → COUNTDOWN → RACING → PAUSED ⇄ RACING
                                                                                       ↘ RESULTS → (再来一次 → COUNTDOWN | 返回菜单 → TRACK_SELECT)

TRACK_SELECT ─(选"教学关卡")→ TUTORIAL(无需倒计时，直接 8 站引导) → TUTORIAL_DONE → TRACK_SELECT
```

- 所有菜单都是**叠加在 canvas 之上的 DOM 层**（`.screen` 绝对定位，`pointer-events` 按需开关）。
- `TUTORIAL` 是**独立状态**，不经过 `RaceSession`：无圈数、无障碍物、无倒计时，直接由 `TutorialDirector` 推进站点（见 7.7）。
- `COUNTDOWN`：3-2-1-GO，期间锁油门/转向，计时从 GO 开始；同时显示键位提示卡（见 10.1）。
- `PAUSED`：`Esc`，冻结物理与计时，显示遮罩（可进设置）；`TUTORIAL` 中 `Esc` 直接退出回 `TRACK_SELECT`。
- 窗口失焦 (`visibilitychange`) 自动暂停，并清空所有按键状态（防粘键）。

---

## 5. 输入与手势方向盘（本项目最关键的部分，务必按此实现）

### 5.1 输入模式（键盘默认）与统一输入接口

**默认操作方式 = 键盘。** 摄像头手势是**可选增强**，必须在 UI 里显式开启，不得默认占用摄像头权限。

`settings.inputMode`（按账号持久化到 localStorage），三种取值：

| 模式 | `steer` 来源 | `throttle` / `brake` 来源 | 说明 |
|---|---|---|---|
| **`keyboard`（默认）** | 键盘 | 键盘 | 零权限、开箱即玩 |
| `hand` | 摄像头（检测到手的 400 ms 内） | 键盘 | 开启时才请求摄像头；键盘随时可接管 |
| `touch` | 屏幕方向盘拖拽 | 屏幕踏板 | 触屏 / 鼠标 |

```ts
type ControlState = {
  steer: number;      // -1(左) .. +1(右)，已平滑
  throttle: number;   // 0..1，已平滑
  brake: number;      // 0..1，已平滑
  handbrake: boolean; // 手刹
  steerSource: 'keyboard' | 'hand' | 'touch' | 'none'; // 调试/UI 显示用
  handSteer?: number; // 手势源原始转向（UI 显示 / 调试）
};
```

**合并规则（必须按此实现 —— 保证"键盘永远能接管"）：**

1. `steer`：**本帧键盘/触屏有非零输入 → 用它**（手动优先）；否则若 `inputMode === 'hand'` 且 400 ms 内检测到手 → 用手势值；否则趋近 0（弹性回中）。
2. `throttle` / `brake` / `handbrake`：只来自键盘或触屏。`settings.autoThrottle = true` 时油门恒为 1（仅供无障碍与自动化测试）。
3. 摄像头**只负责方向盘**，不负责油门/刹车。

#### 键盘完整映射（默认操作方式，全部必须实现）

| 操作 | 按键 | 行为 |
|---|---|---|
| **加速** | `W` / `↑` | `throttle` 斜坡升至 1（≈0.25 s 到 95%），松开后回落 |
| **滑行减速** | 松开 `W`/`↑`（不按 `S`） | 发动机制动 `engineBrake ≈ 2.5 m/s²` + 风阻/滚阻自然减速 |
| **刹车** | `S` / `↓` | `brake` 斜坡升至 1（≈0.15 s），可刹停 |
| **倒车** | 停稳后**继续按住** `S`/`↓` 0.35 s | 进入倒车，最高 `MAX_REVERSE` |
| **转向** | `A` / `D` · `←` / `→` | `steer` 以 `k=14 /s` 趋近 ±1，松开以 `k=18 /s` 回中 |
| **手刹 / 甩尾** | `Space` | `handbrake = true`：额外减速 + 横摆增益（见 6.2） |
| 切换视角 | `C` | 第三/第一人称平滑过渡 |
| 重置车辆 | `R` | 回到最近中心线，速度归零 |
| 暂停 | `Esc` | 冻结物理与计时 |
| 摄像头预览开关 | `P` | 仅 `hand` 模式有效 |
| 手势标定 | **长按 `F`** 1.5 s | 见 5.5（`Space` 已被手刹占用） |
| 调试面板 | `F1` | FPS / 输入源 / 手部状态 / `throttle`·`brake` 数值 |

按键平滑（**帧率无关**，统一用 `v += (target - v) * (1 - Math.exp(-k * dt))`）：

```ts
const K_THROTTLE_UP = 12, K_THROTTLE_DOWN = 10;   // 0→95% ≈ 0.25 s
const K_BRAKE_UP    = 20, K_BRAKE_DOWN    = 14;   // 0→95% ≈ 0.15 s
const K_STEER_IN    = 14, K_STEER_RETURN  = 18;
```

实现要求：
- 同时监听 `keydown` / `keyup`；对 `↑ ↓ ← →` 和 `Space` 调 `preventDefault()`（**否则页面会滚动/翻页**）；忽略 `event.repeat`。
- 窗口 `blur` / `visibilitychange` 时清空所有按键状态，避免"粘键"卡在满油门。
- **不要**用 `lerp(a, b, 0.2)` 这类帧率相关写法。
- HUD 右下踏板条实时显示 `throttle` / `brake`，让玩家看到斜坡确实生效。

### 5.2 MediaPipe HandLandmarker 接入

```ts
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const vision = await FilesetResolver.forVisionTasks('/wasm');   // 指向 public/wasm，不要带结尾斜杠
const handLandmarker = await HandLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate: 'GPU' },
  runningMode: 'VIDEO',
  numHands: 2,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
});
// 每帧：const res = handLandmarker.detectForVideo(videoEl, performance.now());
// res.landmarks: NormalizedLandmark[][]   // x,y ∈ [0,1]，y 轴向下
```

注意：
- **`delegate: 'GPU'` 失败时自动回退 `'CPU'`**（try/catch 重建）。
- `detectForVideo` 的时间戳必须**严格递增**，否则抛错。
- 检测频率限制在 **30 Hz**，与渲染解耦（用累加器，不要每个 RAF 都跑）。
- `getUserMedia` 只在 `localhost` 或 `https` 下可用 → README 里写清楚；手机调试用 `npm run dev -- --host`。
- 摄像头被拒绝/不可用时：`HandSource.available = false`，UI 显示降级提示徽章，全部退回键盘/触屏。

### 5.3 双手 → 方向盘角度（数学细节，必须严格照做）

约定：
- **转向值 `steer > 0` 表示向右打方向**（后续物理模型依赖此约定）。
- 预览视频用 CSS `transform: scaleX(-1)` 做镜像（玩家看到的是"照镜子"）。

步骤：
1. 把 landmark 坐标转换到镜像空间：`mx = 1 - lm.x`，`my = lm.y`（y 向下）。
2. **不要依赖 MediaPipe 的 handedness**（镜像后左右标签会反过来）。取双手的**掌心点**（landmark `0` 腕点，或 `9` 中指 MCP，二者取均值更稳）分别在镜像空间的坐标，按 `mx` 排序：`A` = 更左的手，`B` = 更右的手。
3. 原始角度：

   ```ts
   const rawAngle = Math.atan2(B.y - A.y, B.x - A.x);  // 弧度，屏幕坐标 y 向下
   ```

   - 双手水平相握（9 点/3 点）→ `rawAngle ≈ 0`
   - 方向盘顺时针（向右打）→ 右手下移 → `dy > 0` → `rawAngle > 0` ✅ 与 `steer > 0 = 右` 一致。
4. **解缠 + 限幅**：`d = wrapToPi(rawAngle - neutralAngle)`；若 `|d| > MAX_ANGLE_RAD`（默认 **1.20 rad ≈ 69°**）则夹到 `sign(d) * MAX_ANGLE_RAD`；再 `steer = clamp(d / MAX_ANGLE_RAD, -1, 1)`。
   - `neutralAngle` 来自标定（见 5.5），默认 `0`。
   - 双手接近竖直时 `atan2` 会跳变 180°，`wrapToPi` + 限幅即可消除症状，不要试图做完整 360° 解缠。
5. **单手机制**（只有 1 只手时更稳健的方案）：用手的镜像空间 `mx` 相对标定中心 `neutralX` 的偏移映射：

   ```ts
   steer = clamp((mx - neutralX) * 2.2, -1, 1);   // 2.2 是可调增益
   ```

   （不要用单手姿态角，实测噪声大。姿态角方案只在 `settings.singleHandGrip = true` 时作为实验选项。）
6. **平滑与死区**：`steer` 先过 **One Euro Filter**（`minCutoff = 1.2`, `beta = 0.02`, `dCutoff = 1.0`），再过死区 `|steer| < 0.045 → 0`（死区外重映射到 0..1，保持连续）。
7. **丢手回中**：连续 **>400 ms** 未检测到手 → `steer` 以 **0.25 s** 时间常数弹性回 0，避免车辆打转。
8. 每帧把 `rawAngle / neutralAngle / 检测手数 / steer` 暴露给调试面板（按 `F1` 显示）。

> ⚠️ 符号最容易出错。实现完必须做一次**实机自检**：把手向右移动 → 屏幕方向盘顺时针转 → 车向右拐。三者任一反向就修正符号并记录在 README 的「符号约定」小节。

### 5.4 虚拟方向盘控件（`WheelWidget`）

- 位置：屏幕**左下角**，直径 ≈ `min(28vh, 240px)`；用内联 SVG 画（外圈 + 3 根辐条 + 轮毂 + 高光弧线），纸感配色。
- 旋转：`visualAngle = steer * (Math.PI / 2)`（±90° 视觉转角），`transform: rotate(...)`，加 60 ms 过渡去掉抖动。
- 检测到手时，在轮圈上画 1–2 个半透明"手掌点"（把归一化手坐标映射到轮盘附近的示意位置），给出识别反馈。
- 同时作为**触屏/鼠标输入**：在轮盘上拖拽（`pointerdown/move/up`），水平位移映射为 `steer`，松手回中。
- 轮盘中心显示 `L` / `R` 微调提示与"标定"按钮。

### 5.5 标定（Calibration）

- 点击轮盘下方的"标定"按钮，或**长按 `F`** 1.5 s：采集该时段内 `rawAngle`（双手）/ `mx`（单手）的均值 → `neutralAngle` / `neutralX`，存 `localStorage`（按账号隔离）。
- UI 有明确的进度反馈（1.5 s 圆环）。
- 提供"恢复默认标定"按钮。

---

## 6. 车辆与物理（街机模型，禁止引入物理引擎）

### 6.1 状态

```ts
type VehicleState = { pos: Vector3; yaw: number; speed: number; /* m/s, 可为负=倒车 */ };
```

坐标系约定（three.js 习惯）：车头朝 **-Z**，`forward = (-sin(yaw), 0, -cos(yaw))`，车体 `mesh.rotation.y = yaw`。

### 6.2 每步计算（固定步长 `dt = 1/120 s`，用累加器）

```ts
// input = ControlState（steer/throttle/brake 已在 5.1 里做过平滑与斜坡）

// 1. 纵向：油门 / 刹车 / 倒车 三态（刹车与倒车共用 S 键，靠 reverseHold 区分）
if (input.brake > 0.01) {
  if (speed > 0.5) {
    speed -= (brakeForce / mass) * input.brake * dt;          // 刹车
    reverseHold = 0;
  } else {
    reverseHold += dt;                                        // 停稳后长按才倒车
    if (reverseHold > 0.35) speed -= (reverseAccel / mass) * input.brake * dt;
  }
} else {
  reverseHold = 0;
  if (input.throttle > 0.01) {
    speed += (engineForce / mass) * input.throttle * dt;       // 加速
  } else {
    const eb = Math.min(Math.abs(speed), engineBrake * dt);    // 松开油门 = 滑行减速
    speed -= Math.sign(speed) * eb;
  }
}

// 2. 风阻 + 滚阻（注意：dragCoef 项按 v·|v|，保证倒车也受阻力）
speed -= (dragCoef * speed * Math.abs(speed) + rollResist * speed) * dt;
speed = clamp(speed, -MAX_REVERSE, topSpeed / 3.6);

// 3. 转向：高速时降低最大转角（否则手感发飘）
const steerAngle = maxSteerRad * input.steer * (1 - 0.55 * clamp(Math.abs(speed) / topSpeed, 0, 1));
let yawRate = (speed / wheelbase) * Math.tan(steerAngle);

// 4. 手刹：额外减速 + 横摆增益（"甩尾"感），速度低时不产生效果
if (input.handbrake) {
  speed -= Math.sign(speed) * Math.min(Math.abs(speed), handbrakeDecel * dt);
  yawRate *= handbrakeYawGain;            // 只放大转向响应，不凭空加速
}

yaw -= yawRate * dt;              // steer>0 → yaw 减小 → 向右 ✅

// 5. 位移
pos.addScaledVector(forward, speed * dt);
```

三种减速方式必须**手感可区分**：
- 松油门 → 慢（发动机制动，`engineBrake`）；
- 按 `S` → 快（`brakeForce`，脚刹）；
- 按 `Space` → 快 + 能甩尾（`handbrakeDecel` + `handbrakeYawGain`）。

附加手感（都要有，但保持在十行以内）：
- **出界**：`|lateralOffset| > halfWidth` → 有效 `topSpeed *= 0.55`、`rollResist *= 2.2`，加轻微镜头抖动（"草地"震感）。
- **车身姿态**：视觉上 `roll = clamp(-yawRate * speed * 0.02, ±0.12)`，`pitch` 随纵向加速度小幅变化。**只改视觉，不改物理**。
- **护栏**：`|lateralOffset| > halfWidth + 0.6` → 推回赛道内并把 `speed *= 0.7`。
- **`R` 键重置**：放回最近的中心线采样点，`yaw` 对齐切线，`speed = 0`。

### 6.3 车辆数值表（`carData.ts`）

| 车名 | mass kg | engineForce N | topSpeed km/h | brakeForce N | dragCoef | rollResist | wheelbase m | maxSteer ° | 配色 |
|---|---|---|---|---|---|---|---|---|---|
| **Paper Dart**（均衡/初始） | 820 | 9500 | 168 | 15000 | 0.32 | 8.5 | 2.55 | 32 | 纸白 + 珊瑚红 |
| **Origami Bolt**（极速/低抓地） | 780 | 12500 | 212 | 16000 | 0.28 | 7.0 | 2.62 | 28 | 米白 + 墨黑 |
| **Kraft Kart**（加速/高抓地/低极速） | 640 | 11000 | 144 | 17000 | 0.36 | 9.5 | 2.30 | 38 | 牛皮纸 + 青绿 |
| **Crane Cruiser**（重型/解锁） | 980 | 10500 | 158 | 18500 | 0.34 | 9.0 | 2.75 | 30 | 灰蓝 + 柚黄 |

全局常量（`vehicle/constants.ts`，所有车共用）：

```ts
export const MAX_REVERSE      = 8;     // m/s
export const reverseAccel     = 6000;  // N
export const engineBrake      = 2.5;   // m/s²，松开油门的滑行减速度
export const handbrakeDecel   = 6.0;   // m/s²
export const handbrakeYawGain = 1.6;   // 手刹时横摆放大倍数
export const REVERSE_HOLD_S   = 0.35;  // 停稳后按住刹车多久进入倒车
```

`Crane Cruiser` 通过"单圈最佳成绩 < 60 s"或"完成 5 场比赛"解锁（简单条件即可，写进 README）。

### 6.4 车身建模（`CarModel.ts`，程序化）

- 用 `BoxGeometry` / `ExtrudeGeometry` / 自定义 `BufferGeometry` 拼：**底盘（楔形）+ 座舱罩 + 前分流器 + 尾翼 + 4 个轮子**。
- 轮子：`CylinderGeometry(r=0.34, r=0.34, w=0.26, radialSegments=10)`，`rotateZ(Math.PI/2)`；前轮随 `steerAngle` 绕 Y 转 ±30°，四轮随 `speed` 绕轴自转。
- 全部材质 `flatShading: true`，车身加 `EdgesGeometry(geom, 25)` 的深色描边 LineSegments。
- 一台车总三角形数控制在 **< 1200**；4 台车共用几何缓存。

---

## 7. 赛道生成（`TrackBuilder.ts`）

### 7.1 数据定义

```ts
type TrackDef = {
  id: string; name: string; nameEn: string;
  kind: 'race' | 'tutorial';     // tutorial = 开放赛道，无圈数/无障碍
  closed: boolean;               // tutorial 为 false
  width: number;                 // 路面宽 m
  laps: number;                  // kind==='tutorial' 时忽略
  points: [number, number][];    // 中心线控制点 (x, z)；closed=false 时不首尾相连
  obstacleDensity: number;       // 每米期望障碍数（tutorial 为 0）
  theme: { road: number; grass: number; sky: [number, number]; accent: number };
};
```

三条竞赛赛道 + 一条教学赛道（数值可微调，但量级请保持）：

| id | 名称 | 类型 | 宽度 | 圈数 | 控制点数 | 障碍密度 | 特征 |
|---|---|---|---|---|---|---|---|
| `tutorial` | 教学关卡 Driving School | `tutorial`（开放） | 18 | — | 5（直道 + 掉头 + 回程） | 0 | 8 个教学站点，见 7.7 |
| `paper-loop` | 纸环赛道 Paper Loop | `race` | 16 | 3 | 6（椭圆 + 一处 S 弯） | 0.02/m | 新手友好，宽 |
| `fold-valley` | 折谷 Fold Valley | `race` | 13 | 3 | 9（连续 S 弯） | 0.05/m | 中等 |
| `kraft-canyon` | 牛皮峡谷 Kraft Canyon | `race` | 10 | 4 | 12（2 个发夹弯） | 0.09/m | 困难，窄 |

### 7.2 几何生成流程

1. 控制点 → `THREE.CatmullRomCurve3(points, closed = trackDef.closed, 'catmullrom', 0.5)`。**`closed:false` 时必须支持**（教学关卡用），此时 `s=0` 与 `s=1` 不相连，两端各加一个"封口"横挡作为终点。
2. 采样 `N = 1000` 个点，预计算：`position[]`、`tangent[]`、`normal[]`（水平右法向 = `tangent × up`）。
3. **路面 ribbon**：左右各 `width/2` 的顶点条带 → `BufferGeometry`，UV 沿长度 `u = i/N * repeat`。材质用程序化纸张纹理（见 8.3）。
4. **路肩/边线**：两条 0.4 m 宽的浅色细带（略高于路面 0.002 m，避免 z-fighting）。
5. **护栏**：外扩 `width/2 + 0.5` 处，用 `InstancedMesh` 摆放立柱（间距 4 m）+ 一条连续的细条带作横杆。
6. **起点线**：在 `s=0` 处贴棋盘格（用 canvas 生成的 8×2 纹理）；`closed:false` 时改名"出发线"、不加棋盘格。
7. **地面**：一块大平面（主题草色）+ 程序化纸纹。
8. **闭合检查**：`closed:true` 时校验首尾法向连续、无自交（控制点手工保证即可）；`closed:false` 时校验两端切线平滑、无自交。

### 7.3 最近点查询（赛道定位核心）

- 维护 `lastIndex`，只在 `lastIndex ± 25` 的窗口内搜索最近采样点（`O(1)` 每帧）；重新放置车辆或重置时全量搜索。
- 由最近点得到：`alongT`（归一化弧长 `i/N`）、`lateralOffset`（带符号的横向距离，右正）、`tangent`。
- `closed: false`（教学关卡）时：索引夹在 `[0, N-1]`，端点外继续用端点处的法向与弧长（不要绕回索引 0）。
- 该函数用于：出界判定、护栏推回、`R` 重置、检查点、小地图、**教学站点触发带判定**。

### 7.4 随机障碍物（`Obstacles.ts`）

- **种子化 RNG**：`mulberry32(seed)`；种子来源 `TrackDef.seed ?? (Date.now() ^ Math.random()*1e9)`，**在 HUD/结算页显示种子**，并把种子写进 URL query（`?track=kraft-canyon&seed=123456`）以便复现。
- 布点算法：
  1. 沿 `alongT` 以 6 m 步长遍历候选位（跳过起点线前后 25 m 以及每个检查点 ±8 m）。
  2. 以 `obstacleDensity` 概率决定是否布点；每个 `alongT` **最多 2 个**障碍。
  3. 横向位置在 `[-halfWidth+2, halfWidth-2]` 内随机，但**必须保证该横截面上存在 ≥ 3.5 m 的连续可通行空隙**（否则改选横向位置或放弃该点）。
  4. 同 `alongT` 的两个障碍横向距离 ≥ 4 m；相邻 `alongT` 组之间距离 ≥ 6 m。
- 类型（含碰撞半径）：`cone` 0.35、`crate` 0.6、`crane`（折纸鹤）0.7、`tireStack` 0.55。全部用 `InstancedMesh`（按类型分组，4 组 draw call）。
- 纯装饰（无碰撞）：赛道边的小纸旗、纸屑。

### 7.5 碰撞

- 车体用**两个圆**近似：圆心在车前后 `±0.9 m`，半径 `0.9`。
- 圆-圆检测 → 沿法线推出重叠，移除速度沿法线的分量，`speed *= 0.55`，0.4 s 内降低操控（模拟失衡），触发镜头抖动 0.25 s + 纸屑粒子爆发。
- `colliders.ts` 里的求解函数**必须是纯函数**，便于单测。

### 7.6 圈数与检查点

- 把 `alongT` 均分为 `K = 8` 个区段作为检查点。
- 车辆必须**按顺序**经过 `0→1→…→7` 才算完成一圈；乱序/跳过不计。
- 从 `alongT≈1` 跨到 `≈0` 且已集齐检查点 → `lap++`。
- 计时：`lapTime`、`bestLap`（按账号+赛道持久化）、`totalTime`、每圈分段（结算页展示）。

### 7.7 教学关卡（Tutorial）—— 新手引导 + 开发测试场景

一条独立赛道（`id: 'tutorial'`、`kind: 'tutorial'`、`closed: false`、`obstacleDensity: 0`），**约 320 m 的开放直道 → 掉头区 → 回程**，沿途布置 8 个站点。

**双重用途（这是它存在的理由，务必都实现）：**

- **玩家侧**：新账号首次登录后主动询问"先到教学关卡熟悉操作？"；"选赛道"页首行固定放教学卡片（带 `新手推荐` 角标）。
- **开发侧**：几何确定、无随机、每站判定独立可断言 —— 用它做调参与回归的固定场景：
  - `?scene=tutorial` → 跳过全部菜单直达（默认车 + `keyboard` 模式）
  - `?scene=tutorial&step=4` → 直接站在第 4 站起点（改判定参数时免去重跑前 3 站）
  - `F2` → 教学调试叠加：当前站、判定量实时值（`speed` / `|Δyaw|` / `lateralOffset` / `cameraMode`）、阈值、本站已耗时
  - `?selftest=1` → 复用本关做无头冒烟测试（见 14）

**站点表**（数据在 `world/TutorialData.ts`，判定在 `game/TutorialDirector.ts`）：

| # | 站点 | 玩家要做的事 | 通过条件（必须可程序化判定） |
|---|---|---|---|
| 1 | 起步 | `W` 加速穿过前方门 | 过门瞬间 `speed ≥ 11 m/s`（≈40 km/h） |
| 2 | 滑行减速 | 松开油门 | 1.5 s 内 `speed` 下降 ≥ 3 m/s，且此期间未按 `S`、`Space` |
| 3 | 刹车停车 | 在停车区内按 `S` 停稳 | 停在停车区矩形内且 `abs(speed) < 0.3 m/s` 持续 0.5 s |
| 4 | 倒车 | 按住 `S` 后向穿过倒车门 | 过门瞬间 `speed < -2 m/s` |
| 5 | 转向 | 蛇形绕过 3 个锥桶门 | 依次通过 3 个门且**无碰撞**（撞了就本站重置，不惩罚） |
| 6 | 手刹掉头 | 在掉头区用 `Space` 完成掉头 | 累计 `|Δyaw| ≥ 150°`，且期间 `handbrake` 至少为真 1 帧 |
| 7 | 切换视角 | 按 `C` 切到第一人称再切回 | 视角状态序列出现完整的 `third → first → third` |
| 8 | 摄像头手势（可选） | 开启手势并保持 3 s | `inputMode === 'hand'` 且连续 3 s `abs(steer) > 0.3`；**无摄像头/拒绝授权 → 自动标记「跳过」并继续** |

规则与实现要求：

- 站点**严格顺序推进**，未完成当前站不判定后续站。
- 每站 = 沿弧长的**触发带** + 一块折纸横幅（canvas 贴图画站点编号与按键提示），进入触发带时横幅高亮。
- 通过 → 短音效 + 绿色对勾 + 横幅变灰；失败（撞锥桶、停车压线）→ 本站重置，无惩罚，不扣时间。
- HUD 顶部显示 `教学 3/8` + 当前站一句提示；`Esc` 随时退出回 `TRACK_SELECT`。
- 全部完成 → `TUTORIAL_DONE` 页：总用时 + "教学完成" + "去跑第一条赛道"；账号写入 `tutorialDone` 标记。
- **判定必须是纯函数**：`evaluateStation(station, telemetry, dt, ctx) → 'idle' | 'active' | 'passed' | 'failed' | 'skipped'`，`TutorialDirector` 只负责推进与发 UI 事件 → 才能在 vitest 里用合成遥测序列测。
- 遥测结构由 `Game` 每帧填充：

  ```ts
  type Telemetry = {
    speed: number; yaw: number; yawPrev: number;
    steer: number; throttle: number; brake: number; handbrake: boolean;
    alongS: number; lateralOffset: number;
    cameraMode: 'third' | 'first'; inputMode: 'keyboard' | 'hand' | 'touch';
    collidedThisFrame: boolean;
  };
  ```

- **不要复用 `RaceSession`**：教学关没有圈数、没有检查点、没有倒计时、没有排名，`laps` 字段对它是无效值（照抄圈数逻辑会导致永远跑不完一圈）。

---

## 8. 美术：折纸 / 纸艺风（`materials.ts`）

### 8.1 调色板（纸感，低饱和暖色）

```ts
export const PALETTE = {
  paperWhite: 0xf4efe4,  kraft: 0xd9c3a0,  kraftDark: 0xb99b74,
  coral:      0xe2725b,  teal:  0x3f7c7a,  yuzu:      0xf0b429,
  charcoal:   0x2b2b2b,  skyTop: 0xfdf8ee, skyBottom: 0xd8e5e3,
  grass:      0xcdd8bd,  road:  0x9aa0a6,
};
```

### 8.2 光照与阴影

- `HemisphereLight(0xfdf8ee, 0xcdd8bd, 1.1)` + 一盏 `DirectionalLight(0xfff6e8, 2.0)` 从 `(60, 90, 40)` 方向照。
- 阴影：`PCFSoftShadowMap`，`dirLight.shadow.camera` 收紧到赛道包围盒，`mapSize 2048`，`bias -0.0005`。车与障碍投/接阴影；护栏、装饰不投。
- 环境色调：`renderer.toneMapping = THREE.ACESFilmicToneMapping`，`toneMappingExposure ≈ 1.05`。

### 8.3 程序化纸张纹理

运行时用 `<canvas>` 生成 512×512：
- 基底色 + **细纤维噪点**（随机短线段，透明度 0.04–0.08）；
- 若干条**折痕**（低对比度直线 + 1px 高光偏移），不透明度 ≈ 0.06；
- 用 `CanvasTexture`，`wrapS/T = RepeatWrapping`，`colorSpace = SRGBColorSpace`，`anisotropy = min(8, maxAnisotropy)`。
- 路面用另一张（灰度纸 + 轻微接缝线），`road` 贴图 `repeat.set(1, 60)`。

### 8.4 关键渲染设置（three r187 注意事项）

- `renderer.outputColorSpace = THREE.SRGBColorSpace`（旧 API `sRGBEncoding` 已移除）；
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`；
- `WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })`；
- `flatShading: true` 用于 `MeshLambertMaterial` / `MeshStandardMaterial` 均可（走屏幕空间导数，不需要非索引几何）；
- `LineBasicMaterial.linewidth` 在多数平台被忽略（恒为 1px），描边效果靠"深色 + 双面"即可，别浪费时间调宽度；
- 天空：大 `SphereGeometry(600)` + `side: BackSide` 的渐变 `ShaderMaterial`（两色 lerp），或 `scene.background` 用 canvas 渐变纹理；配合 `scene.fog = new THREE.Fog(color, 120, 520)`。

### 8.5 性能预算

- 目标：**1080p / 集显 / 稳定 60 fps**。
- draw call **< 200**；障碍、树木、护栏立柱必须用 `InstancedMesh`。
- 粒子池：120 个纸屑三角面，循环复用，不用时 `visible = false`。

---

## 9. 摄像机（`CameraRig.ts`）

### 9.1 第三人称（默认）

```
后方偏移（车体局部坐标）：(0, 2.15, 6.4)
注视点：车位置 + 局部 (0, 1.0, -6)（看向前方）
```

- 位置用**临界阻尼弹簧**跟随（`lerp` 系数按帧时间归一：`1 - Math.exp(-k*dt)`，`k ≈ 8`）；注视点 `k ≈ 12`。
- 速度感：`fov = 62 + 14 * clamp(speed / topSpeed, 0, 1)`，`updateProjectionMatrix()`。
- 碰撞抖动：撞击时对 camera 位置加 `noise * decay` 偏移。
- 永远不低于地面：`camera.position.y = max(camera.position.y, 0.8)`。

### 9.2 第一人称

```
座舱位置：车体局部 (0, 1.12, -0.35)（略靠后，能看到方向盘）
朝向：车头方向；roll 随横向加速度倾斜 ±3°
```

- 在第一人称时，在相机前下方放一个**会跟着 `steer` 旋转的方向盘模型**（复用 WheelWidget 的旋转值，视觉 ±120°），增强代入感。
- 显示 A 柱/仪表遮挡（简单的深色边框矩形）来营造座舱感。

### 9.3 切换

- `C` 键或 HUD 按钮切换，**300 ms 平滑过渡**（对位置与注视点做 easeInOutCubic 插值），不要硬切。
- 切换后 HUD 显示当前视角名称 1.2 s。

---

## 10. UI / UX

### 10.1 屏幕

| 屏幕 | 内容 |
|---|---|
| **登录 LOGIN** | 昵称输入（2–12 字，trim，重名提示）、"开始"、"以访客身份游玩"；下方列出已有账号可一键进入（可删）。零后端，纯 localStorage。<br>**操作方式选择**（分段控件，默认高亮"键盘"）：`键盘（默认）` / `摄像头手势` / `触屏`，选择结果按账号持久化。<br>**首次登录后**弹出一张询问卡：`先到教学关卡熟悉操作？` `[去教学]` `[直接比赛]`，附"不再询问"勾选（写入账号，`settings.skipTutorialPrompt`）。 |
| **车库 GARAGE** | 4 台车的卡片（名称/三段条形数值：极速·加速·操控/解锁状态），左侧 3D 预览（可拖拽旋转），"选定"→ 赛道选择。 |
| **设置（叠加层）** | 操作方式切换、主音量/静音、`autoThrottle`（辅助油门）、重置手势标定、清除本地数据。可从 LOGIN 与 PAUSED 打开。 |
| **选赛道 TRACK_SELECT** | **首行固定为"教学关卡"卡片**（角标 `新手推荐`，`tutorialDone` 后角标变 `可重玩`）；下面 3 张竞赛赛道卡片（缩略图 = 用 canvas 2D 画出中心线俯视图）、难度星级、圈数、最佳成绩、种子输入框（留空=随机）。 |
| **教学关卡 TUTORIAL** | 见 7.7：HUD 顶部 `教学 n/8` + 当前站提示，横幅高亮，完成页显示总用时。`Esc` 退出。 |
| **HUD** | 左上：圈数 `2/3`、当前圈时间、最佳圈、差速（±s）；右上：种子 + 帧率（`F1` 才显示）；左下：虚拟方向盘；右下：速度表（大号数字 km/h + 圆弧进度）、**油门/刹车踏板条**（两条独立竖条，实时反映 `throttle`/`brake`）；中上：视角切换按钮、暂停。中下：3-2-1 倒计时。 |
| **键位提示卡** | 每场比赛 `COUNTDOWN` 期间在屏幕底部显示 3 s 半透明卡片：`W/↑ 加速　S/↓ 刹车·倒车　A/D 转向　Space 手刹　C 视角　R 重置`。可点击"不再显示"（持久化）。 |
| **结算 RESULTS** | 总时间、每圈分段、最佳圈、是否破纪录、种子、"再来一次"/"换赛道"/"返回车库"。 |

### 10.2 样式

- 全部自己写 CSS，**不引第三方 UI 库**。
- 纸感：卡片轻微旋转（`-0.6deg ~ 0.6deg`）、`box-shadow: 0 6px 0 rgba(0,0,0,.12)` 做"纸张厚度"、撕边用 `clip-path: polygon(...)` 少量点缀。
- 字体用系统字体栈；中文要能正常显示。
- 响应式：`1280×720` 到 `1920×1080` 正常；小窗口（≥ 900px 宽）可用即可，不做移动端精细适配。
- 无障碍：所有按钮可 Tab 聚焦、有 `:focus-visible` 样式。

---

## 11. 音频（M5，可选但建议做）

全部用 **WebAudio 合成**，不加载任何音频文件：
- 引擎：`OscillatorNode(sawtooth)` + `BiquadFilterNode(lowpass)`，`frequency = 60 + 220 * (speed/topSpeed)`，`filter.frequency = 400 + 2400 * 油门`。
- 轮胎尖叫：`BufferSource`（白噪声 buffer）+ 带通，漂移/出界时提升增益。
- 撞击：短噪声包 + 快速衰减；UI 点击：短方波 blip。
- **必须在首次用户手势（点击"开始"）后创建 `AudioContext`**，遵守自动播放策略；提供静音开关并持久化。

---

## 12. 里程碑与验收标准（按顺序交付，每步都要能跑）

### M1 — 骨架 + 能开
- [x] `npm run dev` 打开即无控制台报错；
- [x] 一条赛道（`paper-loop`）可见，车在起点，追尾视角；
- [x] **键盘（默认操作方式）完整可用**：`W`/`↑` 加速、松开滑行减速、`S`/`↓` 刹车、停稳后长按倒车、`A`/`D` 转向、`Space` 手刹、`C` 视角、`R` 重置、`Esc` 暂停；
- [x] 三种减速手感可区分：松油门慢、`S` 快、`Space` 快且能甩尾；
- [x] 页面滚动已被 `preventDefault` 屏蔽（按方向键/空格不会滚动页面）；切到别的窗口再切回来不粘键；
- [x] 出界减速，圈数与计时正确；
- [x] **`?scene=tutorial` 可直达教学关卡**，且前 3 站（起步/滑行减速/刹车停车）判定正确 —— 后续所有驾驶手感的调参都在这个场景里做，不靠随机赛道碰运气；
- [x] `npm run build` 通过。

### M2 — 车库与菜单
- [x] 登录（含重名/长度校验）、车库选车（3D 预览）、选赛道（含缩略图与最佳成绩）、结算页闭环；
- [x] **教学关卡完整可用**：8 站全部可过（第 8 站无摄像头时自动跳过），完成后写 `tutorialDone`、选赛道页首行角标变为"可重玩"；
- [x] 首次登录出现"去教学 / 直接比赛"询问卡，勾选"不再询问"后不再弹；
- [x] `?scene=tutorial&step=N` 可跳到任意站，`F2` 调试叠加显示判定量与阈值；
- [x] 4 台车数值差异**可感知**（同一条赛道上尾速/入弯表现不同）；
- [x] 刷新页面后账号、最佳成绩、选中车辆、`tutorialDone`、`skipTutorialPrompt` 保留。

### M3 — 手势方向盘（可选增强，作为默认键盘之上的叠加）
- [x] LOGIN 里的操作方式默认是**键盘**；切到"摄像头手势"才请求摄像头权限；
- [x] 摄像头权限流程正确；拒绝后自动降级回键盘并提示；
- [x] 手势模式下方可用方向盘，但**按住 A/D 时键盘立即接管**（不被摄像头劫持）；
- [x] 双手水平 → `steer≈0`；双手顺时针 → `steer>0`（数学自检覆盖）；
- [x] 标定（点按钮）可用并持久化；丢手 400 ms 后平滑回中；
- [x] 屏幕方向盘控件跟随旋转（键盘输入时也跟随），手部检测点可见；
- [x] 检测 30 Hz 限频；
- [x] **符号自检**通过并写入 README。

### M4 — 障碍、赛道差异、第一人称
- [x] 教学关卡 + 3 条竞赛赛道均可进入；随机障碍物生成且**每个布点横截面留有 ≥3.5 m 通道**；
- [x] 种子可复现：同种子两次生成的障碍位置完全一致；
- [x] 撞障碍有推出、减速、抖动与纸屑；
- [x] 第一/第三人称可平滑切换，第一人称能看到会转的方向盘。

### M5 — 打磨
- [ ] 音效、粒子、`F1` 调试面板、暂停/失焦处理；
- [ ] 目标机 1080p ≥ 55 fps；
- [ ] `README.md` 完整（玩法、操作表、手势说明、标定说明、符号约定、目录说明、已知限制），且**键位表与本文件 5.1 完全一致**。

---

## 13. 必须写的测试（vitest，只测纯逻辑）

```
tests/steeringMath.test.ts   // atan2 映射方向、wrapToPi、限幅、死区重映射、丢手回中曲线
tests/track.test.ts          // 闭环采样非空、法向单位化、最近点查询准确、lateralOffset 符号正确（右为正）
tests/lapLogic.test.ts       // 检查点必须按序、跳检查点不计圈、过线计圈、分段计时求和
tests/physics.test.ts        // steer>0 → yaw 减小 → 世界坐标向 +X 偏；出界降速；刹车不出现负向抖动
tests/obstacles.test.ts      // 同种子同结果；每横截面留足 3.5 m 通道
tests/keyboard.test.ts       // 按键斜坡帧率无关（不同 dt 下 0.25 s 达 95%）；松键回落；blur 清空状态
tests/tutorial.test.ts       // 8 个站点判定函数：合成遥测序列 → idle/active/passed/failed
```

`tests/tutorial.test.ts` 必须覆盖：

- 每站至少 1 个"通过"与 1 个"失败"用例（如：过门速度 9 m/s → 不通过；12 m/s → 通过）；
- 站点**顺序推进**：未过第 2 站时，即使满足第 3 站条件也不计入；
- 第 5 站撞锥桶 → `failed` 且可重试（重置后 `idle`）；
- 第 8 站 `inputMode !== 'hand'` → 判定为 `skipped`，且不阻塞后续流程/完成；
- 教学关（`closed:false`）**不产生圈数**：把同样的遥测喂给 `RaceSession` 应保持 0 圈（防止误复用闭环逻辑）。

`tests/physics.test.ts` 必须覆盖这几个**键盘操作**语义（都是本次新增、容易写错的行为）：

- 按住油门 1 s 后 `speed > 0`，且不超过 `topSpeed/3.6`；
- **松开油门**（`throttle=brake=0`）后 `speed` 单调下降且不越过 0（不能反向弹）；
- 按住刹车：`speed > 0.5` 时快速降到 0，**不会**直接变负；继续按住 0.35 s 后 `speed < 0`；
- `handbrake=true` 时同样 1 s 内的减速量 > 仅松油门时的减速量（"手刹比滑行刹得狠"）；
- 手刹不改变 `throttle` 的加速能力（仍然能加速，只是同时被减速）。

运行：`npm test`。**测试必须真实通过**，不允许 `skip` 掉失败用例。

---

## 14. 验证流程（做完必须执行）

1. `npm install` → `npm test` → `npm run build` 全部成功。
2. `npm run dev`，用浏览器工具打开 `http://localhost:5173`：
   - `readPage` / 截图确认首屏菜单渲染正常；
   - 走一遍：登录（确认默认选中"键盘"）→ 车库 → 选赛道 → 倒计时 → 开一段 → 暂停 → 结算；
   - **键盘实操**：`W` 加速到高速 → 松开看滑行减速 → `S` 刹车 → 停稳后长按 `S` 确认倒车 → `A/D` 转向 → `Space` 甩尾 → `C` 切视角 → `R` 重置；
   - **教学关卡实操**：`?scene=tutorial` 进入，从第 1 站走到第 8 站（无摄像头时第 8 站应自动跳过），确认横幅、判定、完成页都正确；
   - 检查浏览器控制台**零 error**（warn 可接受）。
3. 加一个 `?selftest=1` 参数：页面加载后自动跑一遍纯逻辑自检（赛道生成、圈数、碰撞、种子复现、**教学 8 站判定（喂合成遥测）**），在页面上输出 PASS/FAIL 列表，便于无摄像头、无头环境下验证。**必须全部 PASS。**
4. 摄像头相关功能若当前环境无摄像头/无法授权，则验证：降级提示正确、键盘/触屏路径全部可用，并在 README 的「已知限制」中写明未实机验证的部分。

---

## 15. 陷阱清单（已知会踩的坑，先看一遍）

| 坑 | 处理 |
|---|---|
| MediaPipe wasm 404 | 必须把 `node_modules/@mediapipe/tasks-vision/wasm` 复制到 `public/wasm`，`forVisionTasks('/wasm')` 不带结尾斜杠 |
| `detectForVideo` 时间戳非递增报错 | 用独立单调时间源，每次 +≥1 ms |
| `getUserMedia` 在非 localhost/非 https 下为 undefined | README 写明；提供 `--host` 方案 |
| 镜像视频导致左右反了 | 只在**坐标层**镜像一次（`mx = 1 - x`），CSS 镜像只管显示；两处都镜像会抵消 |
| 转向符号反 | 见 5.3 第 3 步与 6.2；物理上 `yaw -= yawRate*dt` 才是"右转" |
| `atan2` 在竖直握持时跳 180° | `wrapToPi` + 限幅，不做全解缠 |
| 路面与路肩 z-fighting | 高差 0.002 m 或用 `polygonOffset` |
| 阴影相机太大导致锯齿 | 收紧到赛道包围盒，随车移动（可选） |
| 音频被浏览器拦截 | 首次点击后再 `new AudioContext()` |
| three r187 API 变更 | 无 `sRGBEncoding`/`useLegacyLights`，用 `outputColorSpace` |
| 障碍物堵死赛道 | 布点时强制校验横截面 ≥3.5 m 通道，并有单测 |
| 方向键/空格让页面滚动 | `keydown` 里对 `ArrowUp/Down/Left/Right`、`Space` 调 `preventDefault()` |
| 切窗口后"粘键"（车一直满油门） | `blur` / `visibilitychange` 时清空按键表 |
| `keydown` 自动重复导致斜坡抖动 | 忽略 `event.repeat`，用布尔状态 + 斜坡，不要每次 keydown 加一次值 |
| 刹车直接变成倒车 | 用 `reverseHold` 门限：停稳 0.35 s 后才进倒车 |
| 松油门滑行把车"刹反"（越过 0 变负速） | `engineBrake` 位移用 `Math.min(|speed|, engineBrake*dt)` 夹住 |
| 空格同时被标定和手刹抢占 | **手刹 = `Space`，标定 = 长按 `F`**，不要复用 |
| 教学关卡套用闭环圈数逻辑 | 教学赛道 `closed:false`、`kind:'tutorial'`，**不走 `RaceSession`**，否则永远跑不完一圈 |
| 第 8 站没摄像头导致教学卡死 | 无可用的 hand 输入 → 该站直接 `skipped` 并继续，绝不能阻塞完成 |
| 开放赛道的最近点查询在端点外发散 | `closed:false` 时索引夹在 `[0, N-1]`，端点外的 `lateralOffset` 用端点法向计算 |
| 大范围 `InstancedMesh` 剔除问题 | 手动 `computeBoundingSphere()` 或用 `frustumCulled = false` 局部组 |

---

## 16. 可选：Blender 资产流程（默认**不执行**）

仅当执行环境中存在 `blender` 可执行文件、且你判断程序化建模不足以表达某件资产时才做：

```bash
blender --background --python tools/blender/build_car.py -- --out public/models/car_dart.glb
```

要求：低多边形（<1500 tri）、平直着色、单位米、车头朝 -Z、Y 向上；导出后用 `GLTFLoader` 加载，**必须保留程序化几何作为 fallback**（加载失败就退回 `CarModel.ts` 的结果）。
若 Blender 不存在：**跳过本节，不要安装 Blender，不要生成占位空 GLB**。

---

## 17. 约束与边界

- ❌ 不使用任何外部图片、模型、音频、字体文件；不引用 CDN 上的运行时资源（除 npm 包与已下载的模型文件）。
- ❌ 不引入 UI 框架、物理引擎、状态管理库。
- ✅ 代码用 TypeScript，命名清晰，模块职责单一；纯逻辑与渲染分离（纯逻辑必须可单测）。
- ✅ 关键但不显然的地方写注释（符号约定、障碍布点约束、标定逻辑）；其余不写废话注释。
- ✅ 所有可调参数集中放在各自模块顶部的 `const` 或 `Settings` 里，便于调参。
- ✅ 中文 UI 文案 + 英文标识符。

---

## 18. 交付物清单

- [ ] 可运行的完整工程（`npm run dev` / `build` / `test` 全绿）
- [ ] **教学关卡可玩**（8 站，无摄像头时第 8 站自动跳过）且可作为开发测试场景直达
- [ ] `README.md`：玩法、**操作表（键盘默认 + 摄像头手势 + 触屏）**、手势标定步骤、符号约定、目录结构、性能、已知限制
- [ ] 全部 5 个里程碑的验收项打勾（在本文件 M1–M5 的 checkbox 上勾选，或在 README 里逐项确认）
- [ ] 无遗留临时文件、无 `console.log` 调试残留（保留 `F1` 调试面板）
