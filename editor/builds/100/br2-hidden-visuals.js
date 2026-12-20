// The renderer normally updates world matrices even inside invisible branches.
// Scope the short-circuit to the current render call. Normal movement, raycasts,
// hitboxes, explicit world-matrix updates and all visible poses keep their paths.
const installed=new WeakSet(), hiddenForThisDraw=new Set();

export function br2WithHiddenActorsSkipped(bots,scene,draw,rawDt) {
  for(const {f} of bots){
    const root=f.char?.group;
    if(!root||root.visible||root.parent!==scene)continue;
    if(!installed.has(root)){
      const update=root.updateMatrixWorld;
      root.updateMatrixWorld=function(force){
        if(hiddenForThisDraw.has(this)){
          // A return to view must recompute the complete hierarchy.
          this.matrixWorldNeedsUpdate=true;
          return;
        }
        return update.call(this,force);
      };
      installed.add(root);
    }
    hiddenForThisDraw.add(root);
  }
  try{return draw(rawDt);}
  finally{hiddenForThisDraw.clear();}
}
