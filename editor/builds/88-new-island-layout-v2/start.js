import '../88/main.js';
for(const id of ['buildtag','hudbuild']){
 const label=document.getElementById(id);
 if(label)label.textContent=label.textContent.replace('Build 88','Build 88 Layout Test 2');
}
