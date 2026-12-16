import * as THREE from 'three';

// Keep the sun on the opening sight line. The reverse view samples just the
// cloud banks at the edges, blending across the join behind the player.
const panorama = `
  uniform sampler2D sunset;
  vec3 sky(vec3 ray) {
    float yaw = atan(ray.z, ray.x) - .18;
    yaw = atan(sin(yaw), cos(yaw));
    float u = yaw / 3.5;
    float v = .098 + asin(clamp(ray.y,-1.,1.)) / 1.19;
    float edge = abs(u);
    float side = sign(u);
    float x = .5 + side * (.499 - abs(.499 - edge));
    vec3 paint = texture2D(sunset, vec2(x,v)).rgb;
    float seam = smoothstep(.77,.8976,edge);
    paint = mix(paint, texture2D(sunset,vec2(1.-x,v)).rgb,.5*seam);
    paint = mix(paint, vec3(.012,.102,.18),smoothstep(.85,1.2,v));
    return mix(vec3(.025,.20,.19),paint,smoothstep(-.04,.08,v));
  }
`;

export function createLagoon(scene, level) {
  const texture = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'sunset.png');
  texture.colorSpace = THREE.SRGBColorSpace;
  const uniforms = { sunset: { value: texture }, time: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(160, 48, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
      }`,
    fragmentShader: panorama + `
      varying vec3 direction;
      void main() {
        gl_FragColor = vec4(sky(normalize(direction)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // All the little pools share one surface. Distort the reflected sky in
  // world space so the ripples don't swim with the camera.
  const water = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: panorama + `
      varying vec3 world;
      uniform float time;
      void main() {
        vec2 p = world.xz;
        vec3 view = normalize(world - cameraPosition);
        float roll = sin(p.x*2.3 + sin(p.y*3.) + time);
        float ripple = sin(p.x*13. + 3.*roll + sin(4.*p.y) - time*2.) + sin(p.y*6. + sin(5.*p.x) + roll + time*1.6);
        vec3 n = normalize(vec3(ripple*.026,1.,roll*.06));
        vec3 light = sky(reflect(view,n));
        vec3 pool = mix(vec3(.006,.075,.092),vec3(.01,.34,.29),.5+.25*ripple);
        vec3 color = mix(pool,light,.054 + .54*pow(1.-abs(view.y),3.));
        color += vec3(.23,.42,.32)*smoothstep(1.93,2.,ripple);
        color = mix(color,vec3(.025,.20,.19),smoothstep(38.,105.,length(world-cameraPosition)));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(250,250), water);
  lagoon.rotation.x = -Math.PI / 2;
  lagoon.position.y = level;
  scene.add(lagoon);
  return { water, update(dt) { uniforms.time.value += dt; } };
}
