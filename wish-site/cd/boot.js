Promise.all([import('../vendor/three.module.min.js?v=08fd7545d13d'), import('./main.js?v=9808ff4f3a9e')])
  .then(([T, player]) => player.mount(T))
  .catch(error => {
    console.error('ASUWISH 3D', error);
    document.querySelector('.transport').hidden = true;
    document.getElementById('surface').hidden = true;
    document.getElementById('model-error').hidden = false;
  });
