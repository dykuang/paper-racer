export type TutorialGate = { s: number; offset: number; width: number };

export type TutorialStation = {
  id: number;
  title: string;
  hint: string;
  activateAt: number;
  startS?: number;
  targetS?: number;
  parkingEnd?: number;
  gates?: TutorialGate[];
  thresholds: string[];
};

export const TUTORIAL_STATIONS: TutorialStation[] = [
  {
    id: 1,
    title: '起步',
    hint: '按 W / ↑ 加速，穿过前方门',
    activateAt: 0,
    startS: 0,
    targetS: 30,
    gates: [{ s: 30, offset: 0, width: 10 }],
    thresholds: ['过门速度 ≥ 11 m/s（约 40 km/h）'],
  },
  {
    id: 2,
    title: '滑行减速',
    hint: '松开油门，让车自然减速',
    activateAt: 45,
    startS: 40,
    targetS: 45,
    thresholds: ['松开油门后 1.5 s 内速度下降 ≥ 3 m/s', '滑行期间不得按 S / ↓ 或 Space'],
  },
  {
    id: 3,
    title: '刹车停车',
    hint: '在停车区内按 S 停稳',
    activateAt: 88,
    startS: 88,
    targetS: 100,
    parkingEnd: 125,
    thresholds: ['停在停车区内', '停稳 0.5 s（|speed| < 0.3 m/s）'],
  },
  {
    id: 4,
    title: '倒车',
    hint: '停稳后按 R 或 R/D 按钮切入 R 挡，再按 W / 油门向后穿过倒车门；完成后停稳切回 D',
    activateAt: 100,
    startS: 112,
    targetS: 96,
    gates: [{ s: 96, offset: 0, width: 10 }],
    thresholds: ['过门速度 ≤ -2 m/s'],
  },
  {
    id: 5,
    title: '转向',
    hint: '蛇形绕过 3 个锥桶门',
    activateAt: 135,
    startS: 138,
    gates: [
      { s: 150, offset: -4, width: 6 },
      { s: 175, offset: 4, width: 6 },
      { s: 200, offset: -4, width: 6 },
    ],
    thresholds: ['按顺序通过 3 个门', '通过位置在门宽 ±3.2 m 内', '全程不得碰撞'],
  },
  {
    id: 6,
    title: '手刹掉头',
    hint: '在掉头区按住 Space 完成掉头',
    activateAt: 203,
    startS: 200,
    targetS: 260,
    thresholds: ['累计 |Δyaw| ≥ 150°', '掉头期间按过 Space（手刹）'],
  },
  {
    id: 7,
    title: '切换视角',
    hint: '按 C 切到第一人称，再切回追尾',
    activateAt: 204,
    startS: 200,
    thresholds: ['视角状态序列 third → first → third'],
  },
  {
    id: 8,
    title: '摄像头手势（可选）',
    hint: '开启手势并保持 3 s；没有摄像头会自动跳过',
    activateAt: 390,
    startS: 390,
    thresholds: ['inputMode = hand', '|steer| > 0.3 持续 3 s', '无摄像头 → 自动跳过'],
  },
];
