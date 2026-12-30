/**
 * GLSL #version 300 es Shaders for NVIDIA B200 Web Art:
 * 1. Anisotropic Silicon + EUV Thin-Film Interference + Solid Cross-Section Plane PBR
 * 2. Hardware-Instanced Micro-Core Canyon & Datacenter Monolith Array
 * 3. Structural Data Rivers, NV-HBI Seam, Optical Tensor Loom & NVLink Filaments
 * 4. GPU-Instanced Swarm Shards, HBM Data Quanta & AI Inference Tokens
 * 5. Quarter-Res Highlight Bloom + Live Bit-Depth Quantization & Block Microscaling Post-Pass
 */

export const SOLID_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 a_color;
layout(location = 3) in vec2 a_uv;

uniform mat4 u_viewProj;
uniform mat4 u_model;

out vec3 v_worldPos;
out vec3 v_localPos;
out vec3 v_normal;
out vec4 v_color;
out vec2 v_uv;
out float v_instGlow;

void main() {
  vec4 wp = u_model * vec4(a_position, 1.0);
  v_worldPos = wp.xyz;
  v_localPos = a_position;
  v_normal = normalize(mat3(u_model) * a_normal);
  v_color = a_color;
  v_uv = a_uv;
  v_instGlow = 0.0;
  gl_Position = u_viewProj * wp;
}
`;

export const INSTANCED_CORE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 a_color;
layout(location = 3) in vec2 a_uv;
layout(location = 4) in vec4 a_instPosScale; // xyz: base world pos, w: xz footprint scale
layout(location = 5) in vec4 a_instMeta;     // x: base height, y: phase, z: matTag, w: mode (0=compute core, 1=datacenter rack)

uniform mat4 u_viewProj;
uniform float u_time;
uniform float u_coreDive;
uniform float u_swarmCycle;
uniform float u_computeLoad;
uniform float u_tideFrontX;
uniform float u_datacenterReveal;
uniform float u_allReduceWave;

out vec3 v_worldPos;
out vec3 v_localPos;
out vec3 v_normal;
out vec4 v_color;
out vec2 v_uv;
out float v_instGlow;

void main() {
  float mode = a_instMeta.w;
  vec3 basePos = a_instPosScale.xyz;
  float xzScale = a_instPosScale.w;
  float hScale = a_instMeta.x;
  float phase = a_instMeta.y;
  float matTag = a_instMeta.z;

  float glow = 0.0;

  if (mode < 0.5) {
    // 4,096 Compute Micro-Pillars inside the Twin Blackwell Dies
    float distCenter = length(basePos.xz - vec2(0.55, 0.14));
    float arrivalWave = smoothstep(0.18, 0.62, u_swarmCycle - distCenter * 0.16 - phase * 0.08);
    float pulse = 0.5 + 0.5 * sin(u_time * 4.2 - distCenter * 7.0 + phase * 6.2831);
    float diveHeight = mix(0.015, hScale * (1.0 + 0.55 * arrivalWave * pulse), u_coreDive);

    // Bandwidth Tide starvation vs full-load contrast (§2.3)
    float fedMask = smoothstep(basePos.x - 0.35, basePos.x + 0.35, u_tideFrontX);
    float loadFactor = mix(0.06, 1.0, clamp(max(u_computeLoad, fedMask * u_computeLoad * 1.15), 0.0, 1.0));

    hScale = diveHeight * (0.65 + 0.35 * loadFactor);
    glow = mix(loadFactor * 0.45, (0.35 + 0.85 * arrivalWave * (0.55 + 0.45 * pulse)), u_coreDive);
  } else {
    // Datacenter NVL72 Monolith Colonnade instances
    float rackAppear = smoothstep(0.02, 0.65, u_datacenterReveal);
    hScale *= rackAppear;
    float radialDist = length(basePos.xz) / 95.0;
    // Scatter wave out (0..0.5), compute flash (0.4..0.7), converge wave back in (0.6..1.0)
    float outWave = 1.0 - abs(u_allReduceWave * 1.8 - radialDist * 0.85);
    float inWave = 1.0 - abs((1.0 - u_allReduceWave) * 1.8 - radialDist * 0.85);
    glow = rackAppear * (0.22 + 0.85 * clamp(max(outWave, inWave), 0.0, 1.0));
  }

  vec3 scaled = vec3(a_position.x * xzScale, a_position.y * hScale, a_position.z * xzScale);
  // Base cube y is in [0, 1] for pillars/racks
  vec3 wp = basePos + scaled;

  v_worldPos = wp;
  v_localPos = a_position;
  v_normal = normalize(a_normal);
  v_color = vec4(a_color.rgb, matTag);
  v_uv = a_uv;
  v_instGlow = glow;
  gl_Position = u_viewProj * vec4(wp, 1.0);
}
`;

export const SOLID_FS = `#version 300 es
precision highp float;

in vec3 v_worldPos;
in vec3 v_localPos;
in vec3 v_normal;
in vec4 v_color;
in vec2 v_uv;
in float v_instGlow;

uniform vec3 u_cameraPos;
uniform float u_time;
uniform float u_opacity;
uniform float u_clipPlaneX;
uniform float u_cityMorph;
uniform float u_computeLoad;
uniform float u_tideFrontX;
uniform float u_hbmFlow;
uniform float u_seamFlow;
uniform vec3 u_cursorWorld;
uniform float u_cursorStrength;

out vec4 outColor;

// Physically-inspired EUV silicon oxide thin-film spectral interference
vec3 thinFilmIridescence(float cosTheta, float filmThickness) {
  float opd = 2.0 * 1.46 * filmThickness * sqrt(max(0.05, 1.0 - 0.42 * (1.0 - cosTheta * cosTheta)));
  vec3 phase = opd * vec3(11.8, 13.4, 15.6);
  vec3 fringe = 0.5 + 0.5 * cos(phase);
  // Restrained obsidian-emerald-champagne-copper palette (zero purple/violet!)
  vec3 jade = vec3(0.32, 0.66, 0.55);
  vec3 champagne = vec3(0.92, 0.78, 0.52);
  vec3 copper = vec3(0.79, 0.45, 0.26);
  vec3 spec = mix(jade, champagne, fringe.x);
  spec = mix(spec, copper, fringe.y * 0.48);
  return spec;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  // World-space solid 3D cross-section plane (§3.5, §4)
  float clipDist = u_clipPlaneX - v_worldPos.x;
  if (clipDist < 0.0) {
    discard;
  }

  float matTag = floor(v_color.a + 0.5);
  vec3 N = normalize(v_normal);
  if (!gl_FrontFacing) {
    N = -N;
  }
  vec3 V = normalize(u_cameraPos - v_worldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - NdotV, 3.6);

  // Solid cross-section cap highlighting along cut plane or exposed interior faces
  if (u_clipPlaneX < 4.5 && (clipDist < 0.032 || !gl_FrontFacing)) {
    float hatch = 0.5 + 0.5 * sin((v_worldPos.y + v_worldPos.z) * 95.0);
    vec3 capCol = mix(vec3(0.55, 0.34, 0.18), vec3(0.95, 0.80, 0.48), smoothstep(0.35, 0.85, hatch));
    float rim = smoothstep(0.032, 0.0, clipDist);
    outColor = vec4(capCol * (0.85 + 0.55 * rim), u_opacity);
    return;
  }

  // Three-point architectural lighting + interactive cursor grazing torch
  vec3 L1 = normalize(vec3(0.52, 0.78, 0.45));
  vec3 L2 = normalize(vec3(-0.68, 0.42, -0.55));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0);

  vec3 baseAlbedo = v_color.rgb;
  float roughness = 0.35;
  float metallic = 0.5;
  vec3 emissive = vec3(0.0);

  if (matTag < 0.5) {
    // 0: Organic Package Substrate (deep emerald-obsidian woven grain)
    float weave = 0.5 + 0.5 * sin(v_worldPos.x * 80.0) * sin(v_worldPos.z * 80.0);
    baseAlbedo = mix(vec3(0.05, 0.085, 0.072), vec3(0.08, 0.135, 0.112), weave * 0.5);
    roughness = 0.58;
    metallic = 0.15;
  } else if (matTag < 1.5) {
    // 1: CoWoS-L Silicon/Organic Interposer with fine damascene RDL copper micro-routing
    vec2 rp = v_worldPos.xz * 26.0;
    float traceX = smoothstep(0.86, 0.96, abs(sin(rp.x * 3.14159)));
    float traceZ = smoothstep(0.86, 0.96, abs(sin(rp.y * 3.14159)));
    float traces = max(traceX, traceZ);
    baseAlbedo = mix(vec3(0.075, 0.088, 0.102), vec3(0.58, 0.41, 0.22), traces * 0.42);
    roughness = mix(0.32, 0.18, traces);
    metallic = mix(0.45, 0.88, traces);
    // Subtle RDL flow pulse during HBM data flow
    float flowWave = 0.5 + 0.5 * sin(length(v_worldPos.xz) * 14.0 - u_time * 5.0);
    emissive += vec3(0.85, 0.62, 0.30) * traces * u_hbmFlow * flowWave * 0.28;
  } else if (matTag < 2.5) {
    // 2: Bare Blackwell Compute Die — Mirror Silicon + EUV Thin-Film Interference + GPC City Circuitry
    baseAlbedo = vec3(0.065, 0.075, 0.085);
    roughness = 0.12;
    metallic = 0.86;

    if (N.y > 0.7) {
      // Procedural Die Floorplan: 8 GPC districts, L2 central boulevard, SM micro-blocks
      float localDieX = abs(v_worldPos.x) - 0.68; // centered inside each twin die
      vec2 gp = vec2(localDieX * 6.2, v_worldPos.z * 5.4);
      vec2 cellId = floor(gp * 4.0);
      vec2 cellUv = fract(gp * 4.0);
      float street = max(
        smoothstep(0.88, 0.98, abs(cellUv.x * 2.0 - 1.0)),
        smoothstep(0.88, 0.98, abs(cellUv.y * 2.0 - 1.0))
      );
      float l2Boulevard = smoothstep(0.16, 0.02, abs(v_worldPos.z));
      float cellSeed = hash21(cellId + vec2(sign(v_worldPos.x) * 13.0, 7.0));

      // Starvation vs Full-Load Contrast on the Silicon Die (§2.3)
      float fedWave = smoothstep(v_worldPos.x - 0.28, v_worldPos.x + 0.28, u_tideFrontX);
      float activeLoad = clamp(mix(0.04, 1.0, fedWave) * u_computeLoad, 0.0, 1.0);
      float starvedFlicker = step(0.92, cellSeed) * (0.3 + 0.7 * sin(u_time * 2.0 + cellSeed * 20.0));
      float fullLoadGlow = (0.35 + 0.65 * cellSeed) * (0.78 + 0.22 * sin(u_time * 5.5 + cellSeed * 12.0));
      float blockActivity = mix(starvedFlicker * 0.16, fullLoadGlow, activeLoad);

      // Nocturnal Metropolis Bloom in Chapter II (§2.1)
      float cityLights = u_cityMorph * (
        street * 0.75 +
        step(0.28, cellSeed) * (0.45 + 0.55 * sin(u_time * 1.8 + cellSeed * 31.0)) * 0.85
      );

      vec3 goldLight = vec3(0.95, 0.76, 0.40);
      vec3 jadeLight = vec3(0.36, 0.78, 0.66);
      vec3 districtCol = mix(goldLight, jadeLight, step(0.68, cellSeed) * 0.45);

      emissive += districtCol * (blockActivity * 0.52 + cityLights * 0.78);
      emissive += vec3(0.98, 0.82, 0.48) * l2Boulevard * (0.18 + 0.55 * u_hbmFlow + 0.45 * u_cityMorph);

      // Cross-die NV-HBI seam edge glow
      float seamEdge = smoothstep(0.22, 0.03, abs(v_worldPos.x));
      emissive += vec3(1.0, 0.84, 0.50) * seamEdge * u_seamFlow * 0.95;
    }
  } else if (matTag < 3.5) {
    // 3: 12-Hi HBM3e Memory Stack — 12 DRAM horizontal wafer strata + vertical TSV gold channels
    baseAlbedo = vec3(0.08, 0.092, 0.105);
    roughness = 0.18;
    metallic = 0.78;
    float strata = smoothstep(0.72, 0.95, abs(sin(v_localPos.y * 12.0 * 3.14159)));
    float tsv = smoothstep(0.84, 0.97, abs(sin((v_worldPos.x + v_worldPos.z) * 44.0)));
    float tsvPulse = 0.5 + 0.5 * sin(v_localPos.y * 18.0 - u_time * 6.5);
    baseAlbedo = mix(baseAlbedo, vec3(0.55, 0.44, 0.25), strata * 0.35);
    emissive += vec3(0.40, 0.85, 0.74) * strata * u_hbmFlow * 0.28;
    emissive += vec3(0.96, 0.78, 0.42) * tsv * tsvPulse * u_hbmFlow * (1.0 - abs(N.y)) * 0.58;
  } else if (matTag < 4.5) {
    // 4: Anisotropic Damascene Copper / Gold (NV-HBI bridge, BGA spheres, NVLink spine, 48V busbar)
    baseAlbedo = v_color.rgb;
    roughness = 0.20;
    metallic = 0.94;
    emissive += baseAlbedo * (0.14 + v_instGlow * 0.55);
  } else if (matTag < 5.5) {
    // 5: Brushed Gunmetal / Nickel Stiffener Frame & NVL72 Monolith Chassis
    float brush = 0.5 + 0.5 * sin((v_worldPos.x + v_worldPos.z) * 110.0);
    baseAlbedo = v_color.rgb * (0.90 + 0.16 * brush);
    roughness = 0.28;
    metallic = 0.85;
    emissive += vec3(0.92, 0.74, 0.40) * v_instGlow * 0.42;
  } else {
    // 6: Liquid Cooling Manifold Tubes (Cold Cyan-Jade Inflow vs Warm Copper Thermal Return)
    baseAlbedo = v_color.rgb;
    roughness = 0.16;
    metallic = 0.25;
    float fluidWave = 0.5 + 0.5 * sin(v_worldPos.y * 4.5 - u_time * 4.0);
    emissive += baseAlbedo * (0.35 + 0.45 * fluidWave);
  }

  // Instance-driven core / rack glow
  if (v_instGlow > 0.001 && matTag < 3.5) {
    emissive += mix(vec3(0.35, 0.78, 0.68), vec3(0.98, 0.80, 0.45), clamp(v_instGlow, 0.0, 1.0)) * v_instGlow * 0.72;
  }

  // Specular & EUV Thin-Film Iridescence
  float shininess = mix(128.0, 12.0, roughness);
  float spec1 = pow(max(dot(N, H1), 0.0), shininess);
  float spec2 = pow(max(dot(N, H2), 0.0), shininess * 0.6);

  vec3 F0 = mix(vec3(0.04), baseAlbedo, metallic);
  if (matTag > 1.5 && matTag < 3.5) {
    // Bare silicon & HBM stacks exhibit EUV thin-film spectral sheen at grazing angles
    vec3 film = thinFilmIridescence(NdotV, 0.42 + 0.08 * sin(v_worldPos.x * 1.7 + v_worldPos.z * 1.3));
    F0 = mix(F0, film, 0.42 + 0.48 * fresnel);
  }

  vec3 diffuse = baseAlbedo * (1.0 - metallic * 0.72) * (0.24 + 0.78 * diff1 + 0.35 * diff2);
  vec3 specular = F0 * (spec1 * 1.15 + spec2 * 0.45 + fresnel * 0.48);

  // Interactive cursor grazing spotlight (§3.5, §4)
  float cursorDist = length(v_worldPos.xz - u_cursorWorld.xz);
  float torch = exp(-cursorDist * cursorDist * 0.55) * u_cursorStrength;
  vec3 Lcursor = normalize(vec3(u_cursorWorld.x - v_worldPos.x, 1.8, u_cursorWorld.z - v_worldPos.z));
  float specCursor = pow(max(dot(N, normalize(Lcursor + V)), 0.0), 42.0);
  vec3 torchCol = thinFilmIridescence(NdotV, 0.52) * (torch * 0.24 + specCursor * torch * 0.65);

  vec3 color = diffuse + specular + emissive + torchCol;

  // Subtle architectural edge highlight
  float edgeRim = smoothstep(0.55, 1.0, 1.0 - NdotV);
  color += F0 * edgeRim * 0.16;

  outColor = vec4(color, u_opacity);
}
`;

export const FILAMENT_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec4 a_flow; // x: arc u (0..1), y: seed, z: category, w: lateral (-1..1)

uniform mat4 u_viewProj;
uniform mat4 u_model;

out vec4 v_flow;
out vec3 v_worldPos;

void main() {
  vec4 wp = u_model * vec4(a_position, 1.0);
  v_worldPos = wp.xyz;
  v_flow = a_flow;
  gl_Position = u_viewProj * wp;
}
`;

export const FILAMENT_FS = `#version 300 es
precision highp float;

in vec4 v_flow;
in vec3 v_worldPos;

uniform float u_time;
uniform float u_opacity;
uniform float u_clipPlaneX;
uniform float u_seamFlow;
uniform float u_hbmFlow;
uniform float u_computeLoad;
uniform float u_loomUnfold;
uniform float u_inferencePhase;
uniform float u_loomPluck;
uniform float u_trayReveal;
uniform float u_rackReveal;
uniform float u_allReduceWave;

out vec4 outColor;

void main() {
  if (v_worldPos.x > u_clipPlaneX) {
    discard;
  }

  float u = v_flow.x;
  float seed = v_flow.y;
  float cat = floor(v_flow.z + 0.5);
  float lat = v_flow.w;

  float coreProfile = exp(-lat * lat * 4.5);
  vec3 col = vec3(0.95, 0.78, 0.44);
  float intensity = 0.0;

  if (cat < 0.5) {
    // 0: NV-HBI Cross-Die Seam Filaments (bidirectional golden light across central seam)
    float dir = seed > 0.5 ? 1.0 : -1.0;
    float packet = 0.5 + 0.5 * sin((u * 8.0 - dir * u_time * 4.8 + seed * 6.283));
    packet = pow(packet, 3.0);
    col = mix(vec3(0.88, 0.65, 0.30), vec3(1.0, 0.92, 0.68), packet);
    intensity = u_seamFlow * (0.28 + 0.95 * packet);
  } else if (cat < 1.5) {
    // 1: HBM3e -> Interposer -> L2 -> Compute Core Inflow Rivers (Cool Jade-Gold)
    float speed = mix(0.9, 3.8, u_computeLoad);
    float packet = fract(u * 3.0 - u_time * speed * 0.45 + seed);
    float head = smoothstep(0.55, 0.96, packet) * smoothstep(1.0, 0.94, packet);
    col = mix(vec3(0.32, 0.82, 0.70), vec3(0.98, 0.86, 0.54), head);
    // When starved (low computeLoad), only a few seeds trickle!
    float activeStream = smoothstep(1.0 - u_computeLoad * 0.92 - 0.08, 1.0 - u_computeLoad * 0.92 + 0.04, 1.0 - seed * 0.85);
    intensity = u_hbmFlow * activeStream * (0.12 + 1.15 * head);
  } else if (cat < 2.5) {
    // 2: Compute Core -> HBM3e Writeback Return Rivers (Warm Burnished Copper-Gold)
    float speed = mix(0.8, 3.4, u_computeLoad);
    float packet = fract((1.0 - u) * 3.0 - u_time * speed * 0.42 + seed);
    float head = smoothstep(0.58, 0.96, packet) * smoothstep(1.0, 0.94, packet);
    col = mix(vec3(0.82, 0.46, 0.24), vec3(1.0, 0.82, 0.48), head);
    float activeStream = smoothstep(0.15, 0.55, u_computeLoad + seed * 0.25);
    intensity = u_hbmFlow * activeStream * (0.10 + 1.05 * head);
  } else if (cat < 3.5) {
    // 3: Tensor Core Optical Jacquard Loom Warp & Weft Beams (§2.5)
    float wave = 0.5 + 0.5 * sin(u * 18.849 - u_time * 5.2 + seed * 6.283);
    float pluck = u_loomPluck * sin(u * 25.0 - u_time * 14.0);
    col = seed > 0.5 ? vec3(0.96, 0.80, 0.46) : vec3(0.46, 0.86, 0.74);
    intensity = u_loomUnfold * (0.30 + 0.78 * pow(wave, 2.5) + abs(pluck) * 0.85);
  } else if (cat < 4.5) {
    // 4: AI Inference Self-Attention Filaments Across 6 Transformer Strata
    float pulsePos = clamp(u_inferencePhase * 1.25 - seed * 0.22, 0.0, 1.0);
    float travel = exp(-pow((u - pulsePos) * 5.5, 2.0));
    col = mix(vec3(0.48, 0.84, 0.74), vec3(1.0, 0.88, 0.58), u);
    intensity = u_loomUnfold * (0.14 + 1.25 * travel);
  } else if (cat < 5.5) {
    // 5: NVLink Tray Mesh & NVL72 5,000-Cable Copper Spine + All-Reduce Convergence
    float packet = 0.5 + 0.5 * sin(u * 12.0 - u_time * 4.5 + seed * 6.283);
    float converge = 0.35 + 0.9 * sin(clamp(u_allReduceWave, 0.0, 1.0) * 3.14159);
    col = mix(vec3(0.85, 0.58, 0.28), vec3(1.0, 0.90, 0.62), pow(packet, 2.0));
    intensity = max(u_trayReveal, u_rackReveal) * converge * (0.22 + 0.85 * pow(packet, 2.5));
  } else {
    // 6: 48V Power Busbar & Liquid Cooling Thermal Flow Lines in NVL72 Rack
    float dir = seed > 0.5 ? 1.0 : -1.0;
    float flow = fract(u * 4.0 - dir * u_time * 0.65 + seed);
    float pulse = smoothstep(0.5, 0.95, flow);
    col = seed > 0.5
      ? vec3(0.96, 0.68, 0.26) // Power delivery / thermal return
      : vec3(0.28, 0.80, 0.74); // Cold liquid inflow
    intensity = u_rackReveal * (0.25 + 0.85 * pulse);
  }

  float alpha = clamp(intensity * coreProfile * u_opacity, 0.0, 1.0);
  if (alpha < 0.004) {
    discard;
  }
  outColor = vec4(col * intensity * coreProfile, alpha);
}
`;

export const PARTICLE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seedA; // xyz: target / home pos, w: rand seed
layout(location = 2) in vec4 a_seedB; // xyz: origin / aux pos, w: mode (0=swarm, 1=hbm, 2=inference, 3=datacenter)

uniform mat4 u_view;
uniform mat4 u_viewProj;
uniform float u_time;
uniform float u_coreDive;
uniform float u_swarmCycle;
uniform float u_hbmFlow;
uniform float u_computeLoad;
uniform float u_loomUnfold;
uniform float u_inferencePhase;
uniform float u_motifIndex;
uniform float u_datacenterReveal;
uniform float u_allReduceWave;
uniform vec3 u_cursorWorld;
uniform float u_cursorStrength;

out vec2 v_quad;
out vec3 v_col;
out float v_alpha;

void main() {
  float mode = floor(a_seedB.w + 0.5);
  float seed = a_seedA.w;
  vec3 pos = vec3(0.0);
  float size = 0.02;
  vec3 col = vec3(0.98, 0.82, 0.48);
  float alpha = 0.0;

  if (mode < 0.5) {
    // Mode 0: Chapter III Parallel Task Fracture -> 4,096 Compute Units Swarm (§2.2)
    // Origin: rotating polyhedral task crystal above GPC canyon; Target: individual compute core!
    float ang = u_time * 0.7 + seed * 6.2831;
    vec3 crystalOrigin = vec3(0.58, 0.92, 0.14) + vec3(
      cos(ang) * a_seedB.x * 0.26 - sin(ang) * a_seedB.z * 0.26,
      a_seedB.y * 0.22,
      sin(ang) * a_seedB.x * 0.26 + cos(ang) * a_seedB.z * 0.26
    );
    vec3 coreTarget = a_seedA.xyz;

    // Repeating choreographed fracture-distribute-complete cycle synced with scroll + subtle wave
    float localT = clamp((u_swarmCycle * 1.35 - seed * 0.28), 0.0, 1.0);
    float descend = smoothstep(0.05, 0.68, localT);
    float ascend = smoothstep(0.76, 1.0, localT);

    vec3 arcMid = mix(crystalOrigin, coreTarget, 0.5) + vec3(0.0, 0.34 * sin(seed * 3.14), 0.0);
    vec3 p1 = mix(crystalOrigin, arcMid, descend);
    vec3 p2 = mix(arcMid, coreTarget, descend);
    pos = mix(p1, p2, descend);
    // Completed task rises gently as harmonic light
    pos.y += ascend * 0.55;

    size = mix(0.026, 0.014, descend) * (0.8 + 0.4 * sin(u_time * 6.0 + seed * 15.0));
    col = mix(vec3(1.0, 0.88, 0.60), vec3(0.42, 0.88, 0.75), descend * (1.0 - ascend));
    alpha = u_coreDive * (0.88 - 0.45 * ascend);
  } else if (mode < 1.5) {
    // Mode 1: Chapter IV HBM3e -> Interposer -> L2 -> Core -> HBM Data Quanta (§2.3)
    vec3 hbmOrigin = a_seedB.xyz;
    vec3 coreDest = a_seedA.xyz;
    float speed = mix(0.22, 0.95, u_computeLoad);
    float loopT = fract(u_time * speed * 0.45 + seed);
    // 0..0.5: HBM -> Interposer -> L2 -> Core; 0.5..1.0: Core -> Interposer -> HBM writeback
    float outbound = loopT < 0.5 ? (loopT * 2.0) : (2.0 - loopT * 2.0);
    float s = smoothstep(0.0, 1.0, outbound);

    vec3 l2Waypoint = vec3(coreDest.x * 0.55, 0.07, coreDest.z * 0.18);
    vec3 a1 = mix(hbmOrigin, l2Waypoint, s);
    vec3 a2 = mix(l2Waypoint, coreDest, s);
    pos = mix(a1, a2, s);
    pos.y += sin(s * 3.14159) * 0.05;

    // Cursor magnetic perturbation (§3.5, §4)
    vec2 diff = pos.xz - u_cursorWorld.xz;
    float d2 = dot(diff, diff);
    pos.xz += normalize(diff + vec2(1e-4)) * exp(-d2 * 1.8) * 0.14 * u_cursorStrength;

    float activeGate = step(seed * 0.88, u_computeLoad * 0.92 + 0.08);
    col = loopT < 0.5 ? vec3(0.42, 0.88, 0.76) : vec3(0.98, 0.76, 0.38);
    size = 0.022;
    alpha = u_hbmFlow * activeGate * 0.9;
  } else if (mode < 2.5) {
    // Mode 2: Chapter VI AI Inference Token Shards Weaving Through 6 Tensor Strata (§2.5)
    // Morph input scattered tokens at y=0.32 -> 3 motif target constellations at y=2.12!
    vec2 motifPt = a_seedA.xz;
    if (u_motifIndex < 0.5) {
      // Motif 0: Spiral Star Lattice
      float a = seed * 12.566;
      float r = 0.22 + 0.72 * sqrt(seed);
      motifPt = vec2(cos(a) * r, sin(a) * r);
    } else if (u_motifIndex > 1.5) {
      // Motif 2: Soaring Wing Prism
      float side = seed > 0.5 ? 1.0 : -1.0;
      float wingU = fract(seed * 2.0);
      motifPt = vec2(side * (0.12 + wingU * 0.95), abs(wingU - 0.35) * 0.65 - 0.22);
    }
    // Motif 1 (default): Calligraphic '光' strokes pre-baked in a_seedA.xz!

    float prog = clamp(u_inferencePhase * 1.22 - seed * 0.18, 0.0, 1.0);
    float smoothProg = smoothstep(0.0, 1.0, prog);

    vec3 entryPos = vec3(a_seedB.x * 1.25, 0.32, a_seedB.z * 1.25);
    vec3 outputPos = vec3(motifPt.x * 0.95, 2.08, motifPt.y * 0.95);

    pos = mix(entryPos, outputPos, smoothProg);
    // Swirl subtly through intermediate tensor loom layers
    float swirl = sin(smoothProg * 3.14159) * 0.24;
    pos.x += cos(seed * 18.0 + u_time * 2.2) * swirl;
    pos.z += sin(seed * 18.0 + u_time * 2.2) * swirl;

    col = mix(vec3(0.45, 0.85, 0.74), vec3(1.0, 0.88, 0.56), smoothProg);
    size = mix(0.030, 0.042, smoothProg);
    alpha = u_loomUnfold * 0.95;
  } else {
    // Mode 3: Chapter VII Datacenter Distributed Scatter & All-Reduce Convergence Pulses (§2.6)
    vec3 centerHub = vec3(0.0, 4.5, 0.0);
    vec3 rackNode = a_seedA.xyz;
    // 0..0.45: scatter out to racks; 0.45..0.60: compute resonance; 0.60..1.0: converge back to center
    float w = u_allReduceWave;
    float radialT = w < 0.5
      ? smoothstep(0.0, 0.48, w)
      : (1.0 - smoothstep(0.55, 0.98, w));
    pos = mix(centerHub, rackNode, radialT);
    pos.y += sin(radialT * 3.14159) * 5.5;

    col = w < 0.5 ? vec3(0.44, 0.86, 0.75) : vec3(1.0, 0.84, 0.48);
    size = 0.48;
    alpha = u_datacenterReveal * 0.88;
  }

  // Camera-facing billboard vectors from view matrix
  vec3 camRight = vec3(u_view[0][0], u_view[1][0], u_view[2][0]);
  vec3 camUp = vec3(u_view[0][1], u_view[1][1], u_view[2][1]);
  vec3 worldCorner = pos + (camRight * a_quad.x + camUp * a_quad.y) * size;

  v_quad = a_quad;
  v_col = col;
  v_alpha = alpha;
  gl_Position = u_viewProj * vec4(worldCorner, 1.0);
  if (alpha < 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;

in vec2 v_quad;
in vec3 v_col;
in float v_alpha;

out vec4 outColor;

void main() {
  // Crisp diamond/star optical kernel (matches lithographic aesthetic)
  float dCircle = length(v_quad);
  float dDiamond = abs(v_quad.x) + abs(v_quad.y);
  float d = mix(dCircle, dDiamond, 0.45);
  if (d > 1.05) {
    discard;
  }
  float glow = exp(-d * d * 3.4);
  float core = smoothstep(0.38, 0.0, d);
  vec3 c = v_col * glow + vec3(1.0, 0.96, 0.86) * core * 0.55;
  outColor = vec4(c * v_alpha, glow * v_alpha);
}
`;

export const FULLSCREEN_VS = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
  // Fullscreen triangle via gl_VertexID (0, 1, 2)
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const BLOOM_FS = `#version 300 es
precision highp float;

in vec2 v_uv;
uniform sampler2D u_sceneTex;
uniform vec2 u_texelSize;

out vec4 outColor;

void main() {
  // 9-tap tent bright-pass filter (only highlights bloom — §4)
  vec3 sum = vec3(0.0);
  float weights[9] = float[9](
    0.0625, 0.125, 0.0625,
    0.1250, 0.250, 0.1250,
    0.0625, 0.125, 0.0625
  );
  int idx = 0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y)) * u_texelSize * 2.2;
      vec3 c = texture(u_sceneTex, v_uv + offset).rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float knee = smoothstep(0.52, 1.05, lum);
      sum += c * knee * weights[idx];
      idx++;
    }
  }
  outColor = vec4(sum, 1.0);
}
`;

export const POST_FS = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_sceneTex;
uniform sampler2D u_bloomTex;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_quantizeAmount;
uniform float u_microscaleAmount;
uniform float u_microscaleSweepX;
uniform vec2 u_loupeCenter;   // Normalized UV (0..1, y top-down converted to bottom-up in JS)
uniform float u_loupeRadius;  // In pixels
uniform float u_loupeActive;  // 0..1

out vec4 outColor;

// 4x4 Ordered Bayer matrix for printmaking / lithographic stipple dithering (§2.4, §4)
float bayer4x4(ivec2 p) {
  int x = p.x & 3;
  int y = p.y & 3;
  int idx = y * 4 + x;
  const float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0 - 0.5;
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Curated 4-tone obsidian-jade-copper-gold woodcut/lithograph ramp for extreme low bit-depth
vec3 woodcutPalette(float q) {
  vec3 c0 = vec3(0.032, 0.038, 0.044); // Deep wafer obsidian
  vec3 c1 = vec3(0.145, 0.255, 0.235); // Etched silicon-oxide jade
  vec3 c2 = vec3(0.680, 0.410, 0.215); // Burnished damascene copper
  vec3 c3 = vec3(0.955, 0.850, 0.590); // Gold leaf highlight
  if (q < 0.34) return mix(c0, c1, q / 0.34);
  if (q < 0.67) return mix(c1, c2, (q - 0.34) / 0.33);
  return mix(c2, c3, (q - 0.67) / 0.33);
}

void main() {
  vec3 rawScene = texture(u_sceneTex, v_uv).rgb;
  vec3 bloom = texture(u_bloomTex, v_uv).rgb;
  vec3 hdr = rawScene + bloom * 0.62;
  vec3 color = acesToneMap(hdr);

  // =========================================================================
  // CHAPTER V (§2.4): PRECISION BIT-DEPTH QUANTIZATION & BLOCK MICROSCALING
  // =========================================================================
  vec2 fragPx = v_uv * u_resolution;
  vec2 loupePx = u_loupeCenter * u_resolution;
  float distLoupe = length(fragPx - loupePx);
  float insideLoupe = smoothstep(u_loupeRadius + 3.0, u_loupeRadius - 3.0, distLoupe) * u_loupeActive;

  float effectiveQuant = max(u_quantizeAmount, insideLoupe * 0.92);
  if (effectiveQuant > 0.002) {
    // Pixelate progressively into coarse lithographic print cells when un-microscaled
    float blockSize = 24.0;
    vec2 blockId = floor(fragPx / blockSize);
    vec2 blockOriginUv = (blockId * blockSize) / u_resolution;
    vec2 blockSpanUv = vec2(blockSize) / u_resolution;

    // Determine whether this block has received Shared-Block Microscaling!
    float sweepMask = smoothstep(v_uv.x - 0.06, v_uv.x + 0.06, u_microscaleSweepX) * u_microscaleAmount;
    float microMask = clamp(max(sweepMask, insideLoupe), 0.0, 1.0);

    // Coarse pixel sampling vs crisp full-resolution sampling inside microscaled blocks
    float pixelStep = mix(mix(1.0, 4.0, effectiveQuant), 1.0, microMask);
    vec2 sampleUv = (floor(fragPx / pixelStep) * pixelStep + 0.5 * pixelStep) / u_resolution;
    vec3 sampleCol = acesToneMap(texture(u_sceneTex, sampleUv).rgb + texture(u_bloomTex, sampleUv).rgb * 0.55);
    float lum = dot(sampleCol, vec3(0.2126, 0.7152, 0.0722));

    // Ordered Bayer + Halftone dot threshold
    float dither = bayer4x4(ivec2(fragPx / max(1.0, pixelStep)));
    vec2 dotCell = fract(fragPx / 7.0) - 0.5;
    float halftone = (0.35 - length(dotCell)) * 0.35;
    float grainOffset = mix(dither * 0.16 + halftone * 0.14, dither * 0.045, microMask);

    // 1. Coarse Global Quantization (only 4 global levels -> severe banding & collapsed dark/mid detail,
    //    yet the twin-die B200 silhouette remains clearly recognizable!)
    float levels = mix(32.0, 4.0, smoothstep(0.0, 0.85, effectiveQuant));
    float coarseQ = floor(clamp(lum + grainOffset, 0.0, 0.999) * levels) / max(1.0, levels - 1.0);
    vec3 coarseImg = woodcutPalette(coarseQ);

    // 2. Shared Block Scale Factor (MX Block Microscaling — 9 samples across this 24x24 block
    //    share ONE local min/max scale factor, keeping only 4 quantized levels per block
    //    yet recovering razor-sharp local gradients, interposer traces & specular relief!)
    vec3 microImg = coarseImg;
    if (microMask > 0.005) {
      float bMin = 1.0;
      float bMax = 0.0;
      vec3 bMeanCol = vec3(0.0);
      for (int by = 0; by < 3; by++) {
        for (int bx = 0; bx < 3; bx++) {
          vec2 suv = clamp(
            blockOriginUv + blockSpanUv * ((vec2(float(bx), float(by)) + 0.5) / 3.0),
            vec2(0.001),
            vec2(0.999)
          );
          vec3 sc = acesToneMap(texture(u_sceneTex, suv).rgb + texture(u_bloomTex, suv).rgb * 0.55);
          float sl = dot(sc, vec3(0.2126, 0.7152, 0.0722));
          bMin = min(bMin, sl);
          bMax = max(bMax, sl);
          bMeanCol += sc;
        }
      }
      bMeanCol /= 9.0;
      float bSpan = max(0.035, bMax - bMin);
      // Quantize local normalized value into strictly 4 levels (2 bits!)
      float localNorm = clamp((lum - bMin) / bSpan + dither * 0.08, 0.0, 0.999);
      float blockQ4 = floor(localNorm * 4.0) / 3.0;
      float reconstructedLum = bMin + blockQ4 * bSpan;

      // Preserve local chromaticity scaled by the shared block factor
      float meanLum = max(0.025, dot(bMeanCol, vec3(0.2126, 0.7152, 0.0722)));
      vec3 blockChroma = clamp(sampleCol / max(0.03, lum), vec3(0.35), vec3(2.2));
      vec3 scaledTint = mix(bMeanCol / meanLum, blockChroma, 0.65);
      microImg = clamp(scaledTint * reconstructedLum, 0.0, 1.0);

      // Subtle architectural micro-block grid lines revealing the shared-scale tiles
      vec2 inTile = fract(fragPx / blockSize);
      float tileBorder = max(
        smoothstep(0.93, 0.99, max(inTile.x, 1.0 - inTile.x)),
        smoothstep(0.93, 0.99, max(inTile.y, 1.0 - inTile.y))
      );
      float sweepEdge = exp(-pow((v_uv.x - u_microscaleSweepX) * 14.0, 2.0)) * u_microscaleAmount;
      float gridVis = tileBorder * (0.16 + 0.55 * sweepEdge + 0.22 * insideLoupe);
      microImg = mix(microImg, vec3(0.92, 0.78, 0.46), gridVis);
    }

    vec3 quantizedResult = mix(coarseImg, microImg, microMask);
    color = mix(color, quantizedResult, smoothstep(0.0, 0.35, effectiveQuant));
  }

  // Optical Loupe subtle brass rim
  if (u_loupeActive > 0.01) {
    float ring = exp(-pow((distLoupe - u_loupeRadius) * 0.55, 2.0)) * u_loupeActive;
    color = mix(color, vec3(0.96, 0.82, 0.50), ring * 0.75);
  }

  // Subtle museum vignette & tactile paper/film micro-grain
  vec2 centered = v_uv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.38;
  color *= clamp(vig, 0.65, 1.0);

  float grain = fract(sin(dot(v_uv * u_resolution + fract(u_time), vec2(12.9898, 78.233))) * 43758.5453);
  color += (grain - 0.5) * 0.012;

  // Convert linear/ACES display output cleanly
  color = pow(max(color, vec3(0.0)), vec3(0.94));
  outColor = vec4(color, 1.0);
}
`;
