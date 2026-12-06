import {WEATHER_TYPES,TIMES_OF_DAY,type Weather,type TimeOfDay} from '../../game/Settings';
export const SEASONS=['spring','summer','autumn','winter'] as const;
export type Season=typeof SEASONS[number];
export type CampusConditions={weather:Weather;season:Season;time:TimeOfDay};
export const DEFAULT_CAMPUS_CONDITIONS:CampusConditions={weather:'clear',season:'summer',time:'day'};
export const WEATHER_LABELS:Record<Weather,string>={clear:'晴天',rain:'雨天',fog:'雾天'};
export const SEASON_LABELS:Record<Season,string>={spring:'春季',summer:'夏季',autumn:'秋季',winter:'冬季'};
export const TIME_LABELS:Record<TimeOfDay,string>={dawn:'清晨',day:'白昼',dusk:'黄昏',night:'夜晚'};
export const CAMPUS_CONDITION_KEY='paper-racer:campus-conditions:v1';
export function normalizeCampusConditions(value:unknown):CampusConditions{
  const v=(value&&typeof value==='object'?value:{}) as Partial<CampusConditions>;
  return {weather:WEATHER_TYPES.includes(v.weather as Weather)?v.weather!:'clear',season:SEASONS.includes(v.season as Season)?v.season!:'summer',time:TIMES_OF_DAY.includes(v.time as TimeOfDay)?v.time!:'day'};
}
export function conditionsFromUrl(params:URLSearchParams){return normalizeCampusConditions({weather:params.get('weather'),season:params.get('season'),time:params.get('time')});}
export function writeCampusConditions(params:URLSearchParams,c:CampusConditions){
  for(const key of ['weather','season','time'] as const)if(c[key]===DEFAULT_CAMPUS_CONDITIONS[key])params.delete(key);else params.set(key,c[key]);
}
export function loadCampusConditions():CampusConditions{try{return normalizeCampusConditions(JSON.parse(localStorage.getItem(CAMPUS_CONDITION_KEY)??'null'));}catch{return {...DEFAULT_CAMPUS_CONDITIONS};}}
export function saveCampusConditions(c:CampusConditions){try{localStorage.setItem(CAMPUS_CONDITION_KEY,JSON.stringify(c));}catch{}}
export function campusConditionLabel(c:CampusConditions){return [WEATHER_LABELS[c.weather],SEASON_LABELS[c.season],TIME_LABELS[c.time]].join(' · ');}
export const SEASON_PALETTES={
  spring:{ground:'#d5dc9d',lawn:'#b9d58b',tree:'#588b4c',leaf:'#9ec06c',accent:'#e9aaa9',hill:'#a8bf80'},
  summer:{ground:'#c7ce89',lawn:'#ccd795',tree:'#376a3f',leaf:'#8eac55',accent:'#d8ae50',hill:'#9fae73'},
  autumn:{ground:'#d8bf82',lawn:'#cbb57b',tree:'#86683c',leaf:'#c19a4e',accent:'#bc6646',hill:'#b2a16c'},
  winter:{ground:'#c7c7ad',lawn:'#b9c19a',tree:'#536e58',leaf:'#94a67e',accent:'#d6d4b0',hill:'#a3ad92'},
} as const;
