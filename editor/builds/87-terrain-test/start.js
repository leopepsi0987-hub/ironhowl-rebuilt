import '../87/main.js';
for (const id of ['buildtag','hudbuild']){
  const label=document.getElementById(id);
  if(label) label.textContent=label.textContent.replace('Build 87','Build 87 Terrain Test');
}
