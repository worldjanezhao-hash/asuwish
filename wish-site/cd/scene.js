export function createScene(T) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34,1,.1,100);
  camera.position.set(0,0,5.4);
  const renderer = new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  document.getElementById('surface').append(renderer.domElement);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;

  // Broad studio reflections bring out the metal edges against the white page.
  const studio = new T.Scene();
  studio.background = new T.Color(0x717170);
  function lightPanel(width,height,position,intensity) {
    const panel = new T.Mesh(new T.PlaneGeometry(width,height), new T.MeshBasicMaterial({
      color: new T.Color().setScalar(intensity),
      side: T.DoubleSide,
      toneMapped: false
    }));
    panel.position.set(...position);
    panel.lookAt(0,0,0);
    studio.add(panel);
  }
  lightPanel(5,2,[-3,4,5],2.5);
  lightPanel(.8,5,[4,0,2],1.9);
  lightPanel(4,2,[0,-4,2],.42);
  lightPanel(4,2,[0,4,.5],.65);
  lightPanel(3.7,3.6,[-4,.7,-1],.74);
  lightPanel(4,3,[0,-1,-4],.6);
  const environment = new T.PMREMGenerator(renderer);
  scene.environment = environment.fromScene(studio,.035,.1,30).texture;
  environment.dispose();

  return {scene, camera, renderer};
}

export function addLighting(T, scene) {
  scene.add(new T.HemisphereLight(0xfdfcfb,0xb2b0ac,.7));
  const light=new T.DirectionalLight(0xfffdf9,1.35);
  light.position.set(-1.6,2.5,10);
  light.castShadow = true;
  light.shadow.mapSize.set(512,512);
  light.shadow.camera.left = light.shadow.camera.bottom = -2.5;
  light.shadow.camera.right = light.shadow.camera.top = 2.5;
  light.shadow.camera.near = 5;
  light.shadow.camera.far = 17;
  light.shadow.normalBias = .008;
  light.shadow.radius = 12;
  light.shadow.blurSamples = 8;
  scene.add(light);
  const bounce = new T.DirectionalLight(0xf9f8f7,.48);
  bounce.position.set(-2,-3,-4);
  scene.add(bounce);
}
