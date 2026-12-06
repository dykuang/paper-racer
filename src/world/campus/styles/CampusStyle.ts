/** Stable entry IDs; deep links deliberately ignore the saved preference. */
export const CAMPUS_STYLES = [
  {id:'classic',label:'经典校园',description:'熟悉的低多边形纸艺校园与完整沙盘。'},
  {id:'storybook',label:'立体折纸故事书',description:'沿道路唤醒印刷纸页与立体剪纸校园。'}
] as const;
export type CampusStyleId = typeof CAMPUS_STYLES[number]['id'];
export const STYLE_STORAGE_KEY='paper-racer:campus-style:v1';
export function parseCampusStyle(value:string|null|undefined):CampusStyleId {
  return CAMPUS_STYLES.find(s=>s.id===value)?.id??'classic';
}
export function loadCampusStyle():CampusStyleId {
  try{return parseCampusStyle(localStorage.getItem(STYLE_STORAGE_KEY));}catch{return 'classic';}
}
export function saveCampusStyle(style:CampusStyleId){
  try{localStorage.setItem(STYLE_STORAGE_KEY,style);}catch{/* storage unavailable */}
}
