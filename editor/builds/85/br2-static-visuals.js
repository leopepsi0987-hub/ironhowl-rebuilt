import * as THREE from 'three';

const IDENTITY=new THREE.Matrix4();

// Everything below this root is positioned once during BR composition. The
// frame changes visibility, instance buffers, draw ranges and water morph
// weights, never the local transforms. Actors and colliders are separate.
export class BRStaticVisuals extends THREE.Group {
  constructor(){
    super();this.cached=false;
    this.cachedParentMatrix=new THREE.Matrix4();this.cachedLocalMatrix=new THREE.Matrix4();
  }
  setCached(enabled){
    this.cached=false;
    if(!enabled)return;
    super.updateMatrixWorld(true);
    this.cachedParentMatrix.copy(this.parent?.matrixWorld??IDENTITY);
    this.cachedLocalMatrix.copy(this.matrix);this.cached=true;
  }
  updateMatrixWorld(force){
    if(!this.cached)return super.updateMatrixWorld(force);
    // A move or reparent of the whole map invalidates the cached subtree.
    if(this.matrixAutoUpdate)this.updateMatrix();
    const parent=this.parent?.matrixWorld??IDENTITY;
    if(!this.cachedParentMatrix.equals(parent)||!this.cachedLocalMatrix.equals(this.matrix)){
      super.updateMatrixWorld(true);
      this.cachedParentMatrix.copy(parent);this.cachedLocalMatrix.copy(this.matrix);
    }else this.matrixWorldNeedsUpdate=false;
  }
}
