// Only generated, reviewed profile art listed here is selectable. Store IDs, not URLs.
import {PROFILE_AVATARS,PROFILE_COVERS} from './profile-catalog.js';
export {PROFILE_AVATARS,PROFILE_COVERS};
export const DEFAULT_AVATAR = Object.freeze({id:'default',name:'Ironhowl emblem',src:'art/icons/wolf.png'});
const storeKey='ih_profile_build125';
export const findAvatar=id=>PROFILE_AVATARS.find(item=>item.id===id)||DEFAULT_AVATAR;
export const findCover=id=>PROFILE_COVERS.find(item=>item.id===id)||null;
export function getProfileArt(){
  let saved;
  try{saved=JSON.parse(localStorage.getItem(storeKey)||'{}')||{};}catch{}
  return {avatar:findAvatar(saved?.avatar || PROFILE_AVATARS[0]?.id),cover:findCover(saved?.cover)};
}
export function setProfileArt(kind,id){
  if(!['avatar','cover'].includes(kind))return false;
  const cur=getProfileArt();
  const item=kind==='avatar'?findAvatar(id):findCover(id);
  if(item?.id!==id && !(kind==='cover' && id===null))return false;
  try{localStorage.setItem(storeKey,JSON.stringify({...{avatar:cur.avatar.id,cover:cur.cover?.id||null},[kind]:id}));}catch{return false;}
  return true;
}
