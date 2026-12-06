import {WEATHER_LABELS,SEASON_LABELS,TIME_LABELS,type CampusConditions} from '../world/campus/CampusConditions';
import { CAMPUS_STYLES,type CampusStyleId } from '../world/campus/styles/CampusStyle';
import { CARS, getCar, isCarUnlocked, type CarSpec, type DriverProgress } from '../vehicle/carData';
import { RACE_TRACKS, TUTORIAL_TRACK, resolveRaceTrack, type TrackDef } from '../world/TrackData';
import { CAMPUS_TRACK_ID } from '../world/CampusRoutes';
import { formatTime } from '../game/RaceSession';
import { parseSeed } from '../game/seed';
import { INPUT_MODES, validateNickname, type Account, type InputMode, type TimeOfDay, type Weather } from '../game/Settings';
import { SHADOW_QUALITIES, type ShadowQuality } from '../world/PaperLighting';
import { GaragePreview } from './GaragePreview';
import { createTrackThumbnail } from './TrackThumbnail';
import { trackBiome, BIOME_LABELS } from '../world/BiomeScenery';

export type LoginPayload = {
  accounts: Account[];
  draftMode: InputMode;
  onStart: (name: string, mode: InputMode) => void;
  onGuest: (mode: InputMode) => void;
  onDelete: (name: string) => void;
  onSettings: () => void;
  onModeChange: (mode: InputMode) => void;
};

export type GaragePayload = {
  account: Account;
  progress: DriverProgress;
  onConfirm: (carId: string) => void;
  onBack: () => void;
  onSettings: () => void;
};

export type TrackSelectPayload = {
  account: Account;
  bestLaps: Record<string, number>;
  onTour: () => void;
  onStart: (trackId: string, seedText: string) => void;
  onBack: () => void;
  onSettings: () => void;
  onConditions: (weather: Weather, timeOfDay: TimeOfDay) => void;
};

export type RaceSummary = {
  track: TrackDef;
  carName: string;
  seed: number;
  laps: number;
  totalTime: number;
  penaltyTime?: number;
  splits: number[];
  bestLap: number;
  previousBest: number;
  record: boolean;
  position: number;
  entrants: number;
};

export type ResultsPayload = {
  summary: RaceSummary;
  onAgain: () => void;
  onTrackSelect: () => void;
  onGarage: () => void;
};

export type TutorialDonePayload = {
  elapsed: number;
  carName: string;
  onContinue: () => void;
};

export type SettingsPayload = {
  account: Account;
  shadowQuality: ShadowQuality;
  onShadowQuality: (quality: ShadowQuality) => void;
  reducedMotion: boolean;
  onReducedMotion: (value: boolean) => void;
  onInputMode: (mode: InputMode) => void;
  onAutoThrottle: (enabled: boolean) => void;
  onManualTransmission: (enabled: boolean) => void;
  onResetCalibration: () => void;
  onClearData: () => void;
  onClose: () => void;
};

const MODE_LABELS: Record<InputMode, string> = {
  keyboard: '键盘（默认）',
  hand: '摄像头手势',
  touch: '触屏',
};

const MODE_NOTES: Record<InputMode, string> = {
  keyboard: '零权限、开箱即玩，推荐。',
  hand: '左手转向，右手上下控制油门和刹车、握拳手刹；停稳后使用 R/D 按钮或 R 切换方向。进入驾驶后标定双手。',
  touch: '拖动方向盘转向，按住油门、刹车或手刹。停稳后按 R/D 切换方向。',
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function actionButton(label: string, className = 'paper-button'): HTMLButtonElement {
  const button = element('button', className, label);
  button.type = 'button';
  return button;
}

function eyebrow(text: string): HTMLElement {
  return element('p', 'eyebrow', text);
}

function screen(className: string): HTMLElement {
  const node = element('section', `screen ${className}`);
  node.tabIndex = -1;
  return node;
}

function stars(difficulty: number): string {
  return '★'.repeat(difficulty) + '☆'.repeat(Math.max(0, 3 - difficulty));
}

export class Screens {
  private preview?: GaragePreview;

  constructor(private readonly root: HTMLElement) {}

  hide(): void {
    this.teardown();
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  showLogin(payload: LoginPayload): void {
    const node = screen('screen-login');
    const layout = element('div', 'login-layout');
    const intro = element('div', 'login-intro');
    intro.append(eyebrow('PAPER RACER · 折纸赛车'));
    const cover = element('div','model-box-cover');
    cover.setAttribute('aria-hidden','true');
    cover.append(element('span','cover-edition','PAPER RACER / MODEL KIT 01'),element('div','cover-car'),element('span','cover-label','FOLD · DRIVE · REPEAT'));
    intro.append(cover, element('h1', undefined, '折一张纸，跑一条街。'));
    intro.append(element('p', 'lede', '全部赛道、车辆与音效都由代码程序化生成。选择操作方式后，输入昵称即可上场。'));

    let mode: InputMode = payload.draftMode;
    const modeRow = element('div', 'segmented');
    const modeNote = element('p', 'mode-note', MODE_NOTES[mode]);
    const modeButtons = INPUT_MODES.map((value) => {
      const button = actionButton(MODE_LABELS[value], 'segment');
      button.addEventListener('click', () => {
        mode = value;
        syncMode();
        payload.onModeChange(value);
      });
      modeRow.append(button);
      return { value, button };
    });
    const syncMode = (): void => {
      for (const entry of modeButtons) entry.button.classList.toggle('active', entry.value === mode);
      modeNote.textContent = MODE_NOTES[mode];
    };
    syncMode();
    const modeBlock = element('div', 'mode-block');
    modeBlock.append(element('p', 'field-label', '操作方式'), modeRow, modeNote);
    intro.append(modeBlock);
    intro.append(element('p', 'privacy-note', '游戏不会请求摄像头权限，除非你主动开启手势模式。'));

    const form = element('form', 'paper-card login-card');
    const label = element('label', 'field-label', '昵称');
    const input = element('input', 'text-input');
    input.name = 'nickname';
    input.maxLength = 12;
    input.autocomplete = 'off';
    input.placeholder = '2–12 个字符';
    label.htmlFor = 'nickname-input';
    input.id = 'nickname-input';
    const error = element('p', 'form-error');
    error.setAttribute('role', 'alert');
    const row = element('div', 'button-row');
    const startButton = element('button', 'paper-button primary', '开始');
    startButton.type = 'submit';
    const guestButton = actionButton('以访客身份游玩', 'paper-button');
    guestButton.addEventListener('click', () => payload.onGuest(mode));
    row.append(startButton, guestButton);

    form.append(label, input, error, row);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const check = validateNickname(input.value, payload.accounts.map((account) => account.name));
      if (!check.ok) {
        error.textContent = check.error;
        input.classList.add('invalid');
        return;
      }
      error.textContent = '';
      input.classList.remove('invalid');
      payload.onStart(check.value, mode);
    });

    const accountList = element('div', 'account-list');
    accountList.append(element('p', 'field-label', '已有账号'));
    if (payload.accounts.length === 0) {
      accountList.append(element('p', 'hint', '还没有账号，输入昵称开始吧。'));
    } else {
      for (const account of payload.accounts) {
        const item = element('div', 'account-item');
        const enter = actionButton('', 'account-enter');
        const name = element('strong', undefined, account.name);
        const meta = element('span', undefined, `${getCar(account.carId).name} · ${account.tutorialDone ? '教学已完成' : '教学未完成'}`);
        enter.append(name, meta);
        enter.addEventListener('click', () => payload.onStart(account.name, mode));
        const remove = actionButton('删除', 'account-delete');
        remove.addEventListener('click', () => {
          if (window.confirm(`删除账号「${account.name}」及其本地成绩？`)) payload.onDelete(account.name);
        });
        item.append(enter, remove);
        accountList.append(item);
      }
    }
    form.append(accountList);

    const settingsButton = actionButton('设置', 'link-button');
    settingsButton.addEventListener('click', () => payload.onSettings());
    form.append(settingsButton);

    layout.append(intro, form);
    node.append(layout);
    this.mount(node);
  }

  showTutorialPrompt(
    account: Account,
    handlers: { onTutorial: () => void; onRace: () => void; onSkipChange: (skip: boolean) => void },
  ): void {
    const node = screen('screen-prompt');
    const card = element('article', 'paper-card prompt-card');
    card.append(eyebrow('第一次上路'));
    card.append(element('h1', undefined, '先到教学关卡熟悉操作？'));
    card.append(element('p', undefined, `${account.name}，教学关卡的 8 个站点会带走完加速、刹车、倒车、转向、手刹和视角切换。`));
    const row = element('div', 'button-row');
    const tutorial = actionButton('去教学', 'paper-button primary');
    tutorial.addEventListener('click', handlers.onTutorial);
    const race = actionButton('直接比赛', 'paper-button');
    race.addEventListener('click', handlers.onRace);
    row.append(tutorial, race);
    const skip = element('label', 'checkbox-row');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = account.skipTutorialPrompt;
    checkbox.addEventListener('change', () => handlers.onSkipChange(checkbox.checked));
    skip.append(checkbox, document.createTextNode('不再询问'));
    card.append(row, skip);
    node.append(card);
    this.mount(node);
  }

  showGarage(payload: GaragePayload): void {
    const node = screen('screen-garage');
    const header = element('header', 'screen-head');
    header.append(eyebrow('02 / WORKBENCH · 车库'));
    header.append(element('h1', undefined, '选择你的折纸赛车'));
    header.append(element('p', 'lede', '数值差异会直接影响同一赛道的尾速、起步与入弯手感。'));
    node.append(header);

    const body = element('div', 'garage-body');
    const previewWrap = element('div', 'garage-preview');
    const previewHost = element('div', 'garage-canvas-host');
    previewHost.id = 'garage-preview';
    const previewHint = element('p', 'preview-hint', '拖拽旋转预览');
    const previewCaption = element('p', 'preview-caption');
    previewWrap.append(previewHost, previewCaption, previewHint);

    const grid = element('div', 'car-grid');
    const unlocked = (car: CarSpec): boolean => isCarUnlocked(car, payload.progress);
    const requested = getCar(payload.account.carId);
    let selected = unlocked(requested) ? requested.id : (CARS.find(unlocked)?.id ?? CARS[0]!.id);

    const cards = CARS.map((car) => {
      const card = element('article', 'car-card');
      card.tabIndex = 0;
      card.setAttribute('role','button');
      card.setAttribute('aria-disabled',String(!unlocked(car)));
      card.append(element('span','model-index',`KIT ${String(CARS.indexOf(car)+1).padStart(2,'0')}`));
      const swatch=element('span','paint-swatch'); swatch.style.backgroundColor=`#${car.bodyColor.toString(16).padStart(6,'0')}`;
      card.append(swatch);
      const title = element('div', 'car-card-head');
      title.append(element('strong', undefined, car.name));
      title.append(element('span', 'car-zh', car.nameEn));
      card.append(title);
      card.append(element('p', 'car-tagline', car.tagline));
      const stats = element('div', 'stat-bars');
      for (const [label, value] of [
        ['极速', car.stats.speed],
        ['加速', car.stats.accel],
        ['操控', car.stats.handling],
      ] as const) {
        const row = element('div', 'stat-bar-row');
        row.append(element('span', undefined, label));
        const track = element('i', 'stat-bar');
        const fill = element('b');
        fill.style.width = `${Math.round(value * 100)}%`;
        track.append(fill);
        row.append(track);
        stats.append(row);
      }
      card.append(stats);
      if (!unlocked(car)) {
        card.classList.add('locked');
        card.append(element('p', 'unlock-hint', `🔒 ${car.unlockHint}`));
      }
      const choose = (): void => {
        if (!unlocked(car)) {
          previewCaption.textContent = `未解锁：${car.unlockHint}`;
          previewCaption.dataset.status = 'warning';
          return;
        }
        selected = car.id;
        previewCaption.dataset.status = '';
        syncSelection();
        this.preview?.setCar(car);
      };
      card.addEventListener('click', choose);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose();
        }
      });
      grid.append(card);
      return { car, card };
    });

    const syncSelection = (): void => {
      for (const entry of cards) {
        const active=entry.car.id === selected; entry.card.classList.toggle('selected',active); entry.card.setAttribute('aria-pressed',String(active));
      }
      const car = getCar(selected);
      previewCaption.textContent = `${car.name} · ${car.nameEn}`;
    };
    syncSelection();

    body.append(previewWrap, grid);
    node.append(body);

    const footer = element('footer', 'screen-foot');
    footer.append(element('span', 'user-chip', `车手 ${payload.account.name}`));
    const spacer = element('div', 'spacer');
    const back = actionButton('返回登录', 'paper-button');
    back.addEventListener('click', payload.onBack);
    const settings = actionButton('设置', 'link-button');
    settings.addEventListener('click', payload.onSettings);
    const confirm = actionButton('选定 → 选赛道', 'paper-button primary');
    confirm.addEventListener('click', () => payload.onConfirm(selected));
    footer.append(spacer, back, settings, confirm);
    node.append(footer);

    this.mount(node);
    this.preview = new GaragePreview(previewHost, getCar(selected));
  }

  showTrackSelect(payload: TrackSelectPayload): void {
    const node = screen('screen-tracks');
    const header = element('header', 'screen-head');
    header.append(eyebrow('03 / ROUTE ATLAS · 选赛道'));
    header.append(element('h1', undefined, '今天跑哪一条？'));
    header.append(element('p', 'lede', '教学关卡保持晴天；竞赛可选天气和昼夜。雨天抓地力降低，刹车距离更长。'));
    node.append(header);

    const seedRow = element('div', 'seed-row');
    const seedLabel = element('label', 'field-label', '赛道 / 障碍随机种子');
    const seedInput = element('input', 'text-input seed-input');
    seedInput.placeholder = '留空 = 随机';
    seedInput.inputMode = 'numeric';
    seedLabel.append(seedInput);
    seedRow.append(seedLabel);
    const weatherLabel = element('label', 'field-label', '天气');
    const weather = element('select', 'text-input condition-select');
    for (const [value, label] of [['clear', '晴朗'], ['rain', '雨天'], ['fog', '浓雾']] as const) {
      const option = element('option', undefined, label);
      option.value = value;
      weather.append(option);
    }
    weather.value = payload.account.weather;
    weatherLabel.append(weather);
    const timeLabel = element('label', 'field-label', '时间');
    const time = element('select', 'text-input condition-select');
    for (const [value, label] of [['dawn', '清晨'], ['day', '白天'], ['dusk', '黄昏'], ['night', '夜晚']] as const) {
      const option = element('option', undefined, label);
      option.value = value;
      time.append(option);
    }
    time.value = payload.account.timeOfDay;
    timeLabel.append(time);
    const updateConditions = (): void => payload.onConditions(weather.value as Weather, time.value as TimeOfDay);
    weather.addEventListener('change', updateConditions);
    time.addEventListener('change', updateConditions);
    seedRow.append(weatherLabel, timeLabel);
    node.append(seedRow);

    const grid = element('div', 'track-grid');
    const tutorialCard = element('article', 'track-card tutorial-card');
    tutorialCard.tabIndex = 0;
    tutorialCard.setAttribute('role','button');
    const thumbWrap = element('div', 'track-thumb-wrap');
    thumbWrap.append(createTrackThumbnail(TUTORIAL_TRACK));
    const tutorialBody = element('div', 'track-body');
    const tutorialTitle = element('div', 'track-title');
    tutorialTitle.append(element('strong', undefined, TUTORIAL_TRACK.name));
    tutorialTitle.append(element('span', 'badge', payload.account.tutorialDone ? '可重玩' : '新手推荐'));
    tutorialBody.append(tutorialTitle);
    tutorialBody.append(element('p', 'track-en', TUTORIAL_TRACK.nameEn));
    tutorialBody.append(element('p', 'track-meta', '8 个教学站点 · 无圈数 · 无障碍'));
    tutorialBody.append(element('p', 'track-best', payload.account.tutorialDone ? '教学已完成，可随时重练' : '未完成'));
    tutorialCard.append(thumbWrap, tutorialBody);
    const startTutorial = (): void => payload.onStart(TUTORIAL_TRACK.id, '');
    tutorialCard.addEventListener('click', startTutorial);
    tutorialCard.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); startTutorial(); }
    });
    grid.append(tutorialCard);

    const campus = RACE_TRACKS.find(track => track.id === CAMPUS_TRACK_ID);
    if (campus) {
      const tour = element('article', 'track-card');
      tour.tabIndex = 0;
      tour.setAttribute('role', 'button');
      const thumb = element('div', 'track-thumb-wrap');
      thumb.append(createTrackThumbnail(campus));
      const body = element('div', 'track-body');
      const title = element('div', 'track-title');
      title.append(element('strong', undefined, '珠海校区（导览）'), element('span', 'badge', '自由探索'));
      body.append(title, element('p', 'track-en', 'Papercraft Campus Explorer'),
        element('p', 'track-meta', '完整路网 · 沙盘 / 自由驾驶'),
        element('p', 'track-best', '无计时、无对手、无随机障碍'));
      tour.append(thumb, body);
      tour.addEventListener('click', payload.onTour);
      tour.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); payload.onTour(); }
      });
      grid.append(tour);
    }

    for (const track of RACE_TRACKS) {
      const card = element('article', 'track-card');
      card.tabIndex = 0;
      card.setAttribute('role','button');
      const thumb = element('div', 'track-thumb-wrap');
      thumb.append(createTrackThumbnail(track));
      const body = element('div', 'track-body');
      const title = element('div', 'track-title');
      title.append(element('strong', undefined, track.name));
      title.append(element('span', 'difficulty', stars(track.difficulty)));
      body.append(title);
      body.append(element('p', 'track-en', track.nameEn));
      const biome = trackBiome(track.id);
      const routeMeta = element('p','track-meta',`${biome ? BIOME_LABELS[biome] + ' · ' : ''}${track.laps} 圈 · 路宽 ${track.width} m`);
      if(track.id===CAMPUS_TRACK_ID){
        const updatePreview=()=>{
          const seed=seedInput.value.trim();
          const route=seed ? resolveRaceTrack(track,parseSeed(seed)) : track;
          thumb.replaceChildren(createTrackThumbnail(route));
          routeMeta.textContent=seed ? `${route.layoutName} · ${route.closed?`${route.laps} 圈`:'单程赛段'}` : '随机环线 / 单程 / 交叉路线';
        };
        seedInput.addEventListener('input',updatePreview); updatePreview();
      }
      if(track.folds?.length)routeMeta.textContent+=' · 折叠纸桥 / 隐藏捷径 / 触发跳台';
      body.append(routeMeta);
      const best = payload.bestLaps[track.id];
      body.append(element(
        'p',
        'track-best',
        track.id === CAMPUS_TRACK_ID ? '开赛抽取路线 · 圈速按路线分别记录' :
          `${best !== undefined && Number.isFinite(best) ? `最佳圈 ${formatTime(best)}` : '尚无成绩'}`, 
      ));
      card.append(thumb, body);
      const start = (): void => payload.onStart(track.id, seedInput.value);
      card.addEventListener('click', start);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); start(); }
      });
      grid.append(card);
    }
    node.append(grid);

    const footer = element('footer', 'screen-foot');
    footer.append(element('span', 'user-chip', `车手 ${payload.account.name} · ${getCar(payload.account.carId).name}`));
    const spacer = element('div', 'spacer');
    const back = actionButton('返回车库', 'paper-button');
    back.addEventListener('click', payload.onBack);
    const settings = actionButton('设置', 'link-button');
    settings.addEventListener('click', payload.onSettings);
    footer.append(spacer, back, settings);
    node.append(footer);

    this.mount(node);
  }

  showResults(payload: ResultsPayload): void {
    const { summary } = payload;
    const node = screen('screen-results');
    const card = element('article', 'paper-card results-card');
    card.append(eyebrow('04 / RACE PASSPORT · 结算'));
    card.append(element('span','result-stamp',summary.record?'NEW RECORD':summary.position===1?'P1 / WINNER':'FINISHED'));
    card.append(element('h1', undefined, `${summary.track.name} 完成`));
    const highlight = element('div', 'result-highlight');
    highlight.append(element('span', undefined, '总时间'));
    highlight.append(element('strong', undefined, formatTime(summary.totalTime)));
    card.append(highlight);

    const rows = element('div', 'result-rows');
    rows.append(resultRow('车辆', summary.carName));
    rows.append(resultRow('赛道罚时', `+${(summary.penaltyTime ?? 0).toFixed(2)} s`));
    rows.append(resultRow('名次', `${summary.position} / ${summary.entrants}`));
    rows.append(resultRow(summary.track.closed?'圈数':'赛段', `${summary.splits.length} / ${summary.laps}`));
    rows.append(resultRow(summary.track.closed?'最佳圈':'最佳用时', formatTime(summary.bestLap)));
    if (summary.track.layoutName) rows.append(resultRow('路线', summary.track.layoutName));
    rows.append(resultRow('种子', String(summary.seed)));
    if (summary.record) {
      rows.append(element('p', 'record-badge', `破纪录！旧纪录 ${formatTime(summary.previousBest)}`));
    }
    card.append(rows);

    const splits = element('div', 'split-list');
    splits.append(element('p', 'field-label', summary.track.closed?'每圈分段':'赛段成绩'));
    summary.splits.forEach((time, index) => {
      splits.append(resultRow(summary.track.closed?`第 ${index + 1} 圈`:'单程完赛', formatTime(time)));
    });
    card.append(splits);

    const row = element('div', 'button-row');
    const again = actionButton('再来一次', 'paper-button primary');
    again.addEventListener('click', payload.onAgain);
    const tracks = actionButton('换赛道', 'paper-button');
    tracks.addEventListener('click', payload.onTrackSelect);
    const garage = actionButton('返回车库', 'paper-button');
    garage.addEventListener('click', payload.onGarage);
    row.append(again, tracks, garage);
    card.append(row);
    node.append(card);
    this.mount(node);
  }

  showTutorialDone(payload: TutorialDonePayload): void {
    const node = screen('screen-tutorial-done');
    const card = element('article', 'paper-card results-card');
    card.append(eyebrow('TUTORIAL COMPLETE'));
    card.append(element('h1', undefined, '教学完成！'));
    card.append(element('p', undefined, `8 个站点全部通过，用时 ${formatTime(payload.elapsed)}。`));
    const rows = element('div', 'result-rows');
    rows.append(resultRow('总用时', formatTime(payload.elapsed)));
    rows.append(resultRow('车辆', payload.carName));
    card.append(rows);
    const row = element('div', 'button-row');
    const next = actionButton('去跑第一条赛道', 'paper-button primary');
    next.addEventListener('click', payload.onContinue);
    row.append(next);
    card.append(row);
    node.append(card);
    this.mount(node);
  }

  showSettings(payload: SettingsPayload): void {
    const node = screen('screen-settings');
    const card = element('article', 'paper-card settings-card');
    card.append(eyebrow('SETTINGS · 设置'));
    card.append(element('h1', undefined, '设置'));

    const modeBlock = element('div', 'mode-block');
    modeBlock.append(element('p', 'field-label', '操作方式'));
    const row = element('div', 'segmented');
    let mode = payload.account.inputMode;
    const buttons = INPUT_MODES.map((value) => {
      const button = actionButton(MODE_LABELS[value], 'segment');
      button.addEventListener('click', () => {
        mode = value;
        for (const entry of entries) entry.button.classList.toggle('active', entry.value === mode);
        note.textContent = MODE_NOTES[mode];
        payload.onInputMode(mode);
      });
      row.append(button);
      return { value, button };
    });
    const entries = buttons;
    const note = element('p', 'mode-note', MODE_NOTES[mode]);
    for (const entry of entries) entry.button.classList.toggle('active', entry.value === mode);
    modeBlock.append(row, note);
    card.append(modeBlock);

    const shadowBlock = element('div', 'mode-block');
    shadowBlock.append(element('p', 'field-label', '阴影画质'));
    const shadowRow = element('div', 'segmented');
    const shadowLabels = { low: '低', medium: '中（默认）', high: '高' };
    const shadowNotes = {
      low: '仅保留柔和车底阴影，减少 GPU 开销。',
      medium: '局部动态阴影 + 车底阴影，兼顾清晰度与性能。',
      high: '更高分辨率、更广范围的局部动态阴影。',
    };
    const shadowNote = element('p', 'mode-note', shadowNotes[payload.shadowQuality]);
    const shadowButtons = SHADOW_QUALITIES.map((quality) => {
      const button = actionButton(shadowLabels[quality], 'segment');
      button.classList.toggle('active', quality === payload.shadowQuality);
      button.setAttribute('aria-pressed', String(quality === payload.shadowQuality));
      button.addEventListener('click', () => {
        for (const entry of shadowButtons) {
          entry.button.classList.toggle('active', entry.quality === quality);
          entry.button.setAttribute('aria-pressed', String(entry.quality === quality));
        }
        shadowNote.textContent = shadowNotes[quality];
        payload.onShadowQuality(quality);
      });
      shadowRow.append(button);
      return { quality, button };
    });
    shadowBlock.append(shadowRow, shadowNote);
    card.append(shadowBlock);
    const motionRow = element('label', 'checkbox-row');
    const motion = element('input'); motion.type = 'checkbox'; motion.checked = payload.reducedMotion;
    motion.addEventListener('change', () => payload.onReducedMotion(motion.checked));
    motionRow.append(motion, document.createTextNode('减少动态效果（关闭速度线、动态 FOV 和镜头震动）'));
    card.append(motionRow);

    const autoRow = element('label', 'checkbox-row');
    const auto = element('input');
    auto.type = 'checkbox';
    auto.checked = payload.account.autoThrottle;
    auto.addEventListener('change', () => payload.onAutoThrottle(auto.checked));
    autoRow.append(auto, document.createTextNode('辅助油门（自动保持全油门，仅用于无障碍与测试）'));
    card.append(autoRow);

    const transmissionRow = element('label', 'checkbox-row');
    const manual = element('input');
    manual.type = 'checkbox';
    manual.checked = payload.account.manualTransmission;
    manual.addEventListener('change', () => payload.onManualTransmission(manual.checked));
    transmissionRow.append(manual, document.createTextNode('手动变速（Q / E 或屏幕按钮换 1～5 挡；停稳后 R / R·D 切换方向；比赛中 M / AT·MT 切换变速模式）'));
    card.append(transmissionRow);

    const calibrationRow = element('div', 'field-row');
    const calibrate = actionButton('恢复默认手势标定', 'paper-button');
    calibrate.addEventListener('click', payload.onResetCalibration);
    calibrationRow.append(calibrate, element('span', 'hint', '返回驾驶画面后重新标定双手'));
    card.append(calibrationRow);

    const dangerRow = element('div', 'field-row');
    const clear = actionButton('清除本地数据', 'paper-button danger');
    clear.addEventListener('click', () => {
      if (window.confirm('清除所有账号、最佳成绩与设置？此操作不可撤销。')) payload.onClearData();
    });
    dangerRow.append(clear, element('span', 'hint', '账号与成绩仅保存在本机 localStorage'));
    card.append(dangerRow);

    const closeRow = element('div', 'button-row');
    const close = actionButton('关闭', 'paper-button primary');
    close.addEventListener('click', payload.onClose);
    closeRow.append(close);
    card.append(closeRow);

    node.append(card);
    this.mount(node);
  }

  showCampusStyle(initial:CampusStyleId,conditions:CampusConditions,onStart:(style:CampusStyleId,conditions:CampusConditions)=>void,onBack:()=>void):void {
    const node=screen('screen-campus-style');
    const card=element('div','campus-style-sheet');
    card.append(eyebrow('PAPER RACER · CAMPUS TOUR'),element('h1',undefined,'选择校园导览风格'));
    let selected=initial;
    const choices=element('div','campus-style-choices');
    const buttons=CAMPUS_STYLES.map(style=>{
      const button=actionButton('','campus-style-choice');
      const art=element('span','campus-style-art '+style.id);
      art.setAttribute('aria-hidden','true');
      art.append(element('i'),element('i'),element('i'));
      button.append(art,element('small',undefined,'风格示意 · 非运行截图'),element('strong',undefined,style.label),element('span',undefined,style.description));
      button.addEventListener('click',()=>{selected=style.id;sync();});
      choices.append(button);return {id:style.id,button};
    });
    function sync(){for(const {id,button} of buttons){button.classList.toggle('active',id===selected);button.setAttribute('aria-pressed',String(id===selected));}}
    sync();
    const selectedConditions={...conditions};
    const environment=element('div','campus-condition-selects');
    for(const [key,label,options] of [['weather','天气',WEATHER_LABELS],['season','季节',SEASON_LABELS],['time','时段',TIME_LABELS]] as const){
      const field=element('label','field-label',label),select=element('select','text-input');select.setAttribute('aria-label',label);
      for(const [value,name] of Object.entries(options)){const opt=element('option',undefined,name);opt.value=value;select.append(opt);}
      select.value=selectedConditions[key];select.addEventListener('change',()=>Object.assign(selectedConditions,{[key]:select.value}));field.append(select);environment.append(field);
    }
    const actions=element('div','button-row');
    const start=actionButton('开始导览','paper-button primary'),back=actionButton('返回','paper-button');
    start.addEventListener('click',()=>onStart(selected,selectedConditions));back.addEventListener('click',onBack);
    actions.append(back,start);card.append(choices,environment,actions);node.append(card);
    node.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onBack();}else if(event.key==='Enter'&&event.target===node){event.preventDefault();onStart(selected,selectedConditions);}});
    this.mount(node);
  }

  private mount(node: HTMLElement): void {
    this.teardown();
    this.root.replaceChildren(node);
    this.root.hidden = false;
    node.focus();
  }

  private teardown(): void {
    this.preview?.dispose();
    this.preview = undefined;
  }
}

function resultRow(label: string, value: string): HTMLElement {
  const row = element('div', 'result-row');
  row.append(element('span', undefined, label), element('strong', undefined, value));
  return row;
}
