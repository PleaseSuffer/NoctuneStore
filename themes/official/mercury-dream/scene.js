/* Mercury Dream — procedural volume and edge-aware antialiasing. */
(() => {
    'use strict';
    const vertex = `attribute vec2 position; varying vec2 uv;
        void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
    const fragment = `precision highp float;
varying vec2 uv;
uniform vec2 resolution, pointer, backgroundMotion;
uniform float backgroundStrength;
uniform vec3 bodyScale, boundsLow, boundsHigh;
uniform mat3 worldToModel;
uniform vec4 balls[5], drops[6], bridges[6], dropAxes[6], dropBounds[6], rippleCenters[4], rippleAmplitudes;
uniform float clock, lightMode, energy, middle, treble, beat, iridescence, attraction, glow, rippleStrength, filmPhase;
float merge(float a,float b,float k) {
    float h=max(k-abs(a-b),0.)/k;
    return min(a,b)-h*h*k*.25;
}
float capsule(vec3 p,vec3 a,vec3 b,float radius) {
    vec3 ab=b-a;
    return length(p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),.0001),0.,1.))-radius;
}
float distanceField(vec3 point) {
    vec3 p=(worldToModel*point)*bodyScale;
    p+=sin(p.yzx*3.7+vec3(clock*.51,-clock*.37,clock*.29))*(.018+middle*.025);
    float d=length(p-balls[0].xyz)-balls[0].w;
    for(int i=1;i<5;i++)d=merge(d,length(p-balls[i].xyz)-balls[i].w,.32+energy*.10);
    for(int i=0;i<6;i++) {
        // A cheap conservative bound avoids evaluating remote droplets and necks
        // at every march step. Directions/stretch are prepared once per frame.
        vec3 boundDelta=p-dropBounds[i].xyz;
        float reach=d+.09+dropBounds[i].w;
        if(reach>0.&&dot(boundDelta,boundDelta)<reach*reach) {
            vec3 relative=p-drops[i].xyz,axis=dropAxes[i].xyz;
            float drop=length(relative-axis*dot(relative,axis)*dropAxes[i].w)-drops[i].w;
            if(bridges[i].w>.003)drop=merge(drop,capsule(p,bridges[i].xyz,drops[i].xyz,bridges[i].w),.07);
            d=merge(d,drop,.09);
        }
    }
    return d*.61;
}
vec3 normalAt(vec3 p) {
    vec2 e=vec2(.0015,-.0015);
    return normalize(e.xyy*distanceField(p+e.xyy)+e.yyx*distanceField(p+e.yyx)+e.yxy*distanceField(p+e.yxy)+e.xxx*distanceField(p+e.xxx));
}
vec3 rippleNormal(vec3 p,vec3 n) {
    vec3 gradient=vec3(0.);
    for(int i=0;i<4;i++) {
        vec3 delta=worldToModel*p-rippleCenters[i].xyz;
        float radius=max(length(delta),.001),age=rippleCenters[i].w;
        float offset=radius-age*1.35;
        float envelope=exp(-offset*offset*7.)*exp(-age*.72)*rippleAmplitudes[i];
        float phase=offset*29.;
        float derivative=envelope*(29.*cos(phase)-14.*offset*sin(phase))*.048;
        gradient+=delta/radius*derivative;
    }
    // Travelling crests bend reflected softboxes; unlike bass scaling they remain
    // visible across the face of the material, including sustained mid frequencies.
    gradient=vec3(dot(worldToModel[0],gradient),dot(worldToModel[1],gradient),dot(worldToModel[2],gradient));
    gradient-=n*dot(n,gradient);
    return normalize(n-gradient*rippleStrength);
}
vec3 environment(vec3 r) {
    vec3 c=mix(vec3(.055,.067,.09),vec3(.38,.43,.49),smoothstep(-.45,.8,r.y));
    float box=smoothstep(.72,.86,dot(r,normalize(vec3(-.6,.65,1.))));
    float strip=exp(-pow((r.x+.28*r.z-.22)*11.,2.))*smoothstep(-.8,.1,r.y);
    float rim=pow(max(0.,dot(r,normalize(vec3(.9,.25,-.6)))),14.);
    c+=box*vec3(1.45,1.53,1.6)+strip*vec3(1.6,1.73,1.88);
    c+=rim*mix(vec3(.35,.68,.77),vec3(.73,.65,.53),lightMode)*1.3;
    c*=1.-.7*exp(-pow((r.x-.7*r.z+.2)*7.,2.));
    return c;
}
void main() {
    float aspect=resolution.x/resolution.y;
    vec2 screen=(uv-.5)*vec2(aspect,1.);
    vec3 ro=vec3(.25+sin(clock*.09)*.3+pointer.x*.15*attraction,.45+pointer.y*.10*attraction,4.9+max(0.,1.1-aspect)*1.25);
    vec3 forward=normalize(vec3(0.,-.03,0.)-ro),right=normalize(cross(forward,vec3(0.,1.,0.))),up=cross(right,forward);
    vec3 rd=normalize(forward*2.35+right*screen.x*2.+up*screen.y*2.);
    vec3 bg=mix(vec3(.017,.023,.037),vec3(.88,.90,.925),lightMode);
    bg+=mix(vec3(.035,.035,.065),vec3(.1,.085,.065),lightMode)*exp(-dot(screen*vec2(.7,1.),screen*vec2(.7,1.))*1.6);
    // Wide, overlapping wave fronts live behind the volume, never on its surface.
    // Smooth analytic widths avoid thin aliased contour lines at lower quality.
    vec2 wavePoint=screen+vec2(.12*backgroundMotion.y,-.08*backgroundMotion.y);
    float waveTime=clock*.24+backgroundMotion.x;
    float edgeFade=1.-exp(-dot(screen*vec2(.85,1.1),screen*vec2(.85,1.1))*2.4);
    for(int i=0;i<4;i++) {
        float layer=float(i);
        float crest=sin(wavePoint.x*(1.9+layer*.24)+waveTime*(.6+layer*.13)+layer*1.7)*(.11+layer*.025);
        crest+=sin(wavePoint.x*.73-waveTime*.38+layer)*.12+(layer-1.5)*.24;
        float distance=wavePoint.y-crest;
        float width=.038+layer*.012+backgroundMotion.y*.015;
        float ribbon=exp(-pow(distance/width,2.));
        float haze=exp(-pow((distance+.065)/(width*2.7),2.));
        vec3 tint=mix(vec3(.13,.21,.30),vec3(-.30,-.27,-.23),lightMode);
        tint=mix(tint,tint.zxy,.25+.2*sin(layer*2.+waveTime*.2));
        bg+=tint*(ribbon*.65+haze*.24)*edgeFade*backgroundStrength*(.65+backgroundMotion.y*.3);
    }
    float ground=(-1.5-ro.y)/rd.y;
    if(ground>0.) {
        vec3 floorPoint=ro+rd*ground;
        float shade=exp(-dot(floorPoint.xz*vec2(.8,.65),floorPoint.xz*vec2(.8,.65)));
        bg*=1.-shade*mix(.5,.27,lightMode);
        bg+=vec3(.065,.085,.11)*exp(-dot(floorPoint.xz-vec2(-1.,1.),floorPoint.xz-vec2(-1.,1.))*.3)*(1.-lightMode*.65);
    }
    vec3 inverseDirection=(step(vec3(0.),rd)*2.-1.)/max(abs(rd),vec3(.00001));
    vec3 box0=(boundsLow-ro)*inverseDirection,box1=(boundsHigh-ro)*inverseDirection;
    vec3 entry=min(box0,box1),exit=max(box0,box1);
    float near=max(0.,max(entry.x,max(entry.y,entry.z))),far=min(exit.x,min(exit.y,exit.z));
    vec3 color=bg;
    if(far>near) {
        float travel=near;
        bool hit=false;
        for(int i=0;i<80;i++) {
            float d=distanceField(ro+rd*travel);
            if(d<.00032*travel){hit=true;break;}
            travel+=max(d,.0003);
            if(travel>far)break;
        }
        if(hit) {
            vec3 p=ro+rd*travel,baseNormal=normalAt(p),n=rippleNormal(p,baseNormal),v=-rd,r=reflect(rd,n);
            float facing=max(0.,dot(n,v)),fresnel=pow(1.-facing,3.);
            vec3 film=.5+.5*cos(vec3(0.,2.1,4.2)+facing*9.+p.y*2.7+clock*.10+filmPhase);
            vec3 tint=mix(vec3(.84,.9,.98),.38+film*.85,iridescence*(.3+fresnel*.7));
            float ao=clamp(distanceField(p+baseNormal*.12)/.12,.25,1.);
            vec3 metal=environment(r)*tint*(.68+.32*ao);
            float spec=pow(max(0.,dot(reflect(-normalize(vec3(-.5,1.,2.)),n),v)),55.);
            metal+=vec3(1.,.96,.89)*spec*(.35+treble*1.6+beat*.4)*glow;
            metal+=film*pow(fresnel,2.)*.10*iridescence*glow;
            metal=mix(metal,metal*.70+vec3(.20,.215,.23),lightMode);
            color=pow(max(1.-exp(-metal*1.25),vec3(0.)),vec3(.83));
        }
    }
    gl_FragColor=vec4(color,1.);
}
`;
    const presentFragment = `precision highp float;
varying vec2 uv;
uniform sampler2D scene;
uniform vec2 inverseResolution;
float luminance(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
    vec3 center=texture2D(scene,uv).rgb;
    vec3 nw=texture2D(scene,uv+vec2(-1.,1.)*inverseResolution).rgb;
    vec3 ne=texture2D(scene,uv+vec2(1.,1.)*inverseResolution).rgb;
    vec3 sw=texture2D(scene,uv+vec2(-1.,-1.)*inverseResolution).rgb;
    vec3 se=texture2D(scene,uv+vec2(1.,-1.)*inverseResolution).rgb;
    float m=luminance(center),a=luminance(nw),b=luminance(ne),c=luminance(sw),d=luminance(se);
    float low=min(m,min(min(a,b),min(c,d))),high=max(m,max(max(a,b),max(c,d)));
    if(high-low<max(.025,high*.10)){gl_FragColor=vec4(center,1.);return;}
    vec2 direction=vec2(-((a+b)-(c+d)),(a+c)-(b+d));
    float reduce=max((a+b+c+d)*.03125,.0078125);
    direction=clamp(direction/(min(abs(direction.x),abs(direction.y))+reduce),vec2(-8.),vec2(8.))*inverseResolution;
    vec3 inner=.5*(texture2D(scene,uv-direction/6.).rgb+texture2D(scene,uv+direction/6.).rgb);
    vec3 outer=inner*.5+.25*(texture2D(scene,uv-direction*.5).rgb+texture2D(scene,uv+direction*.5).rgb);
    float light=luminance(outer);
    gl_FragColor=vec4(light<low||light>high?inner:outer,1.);
}
`;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    function hashText(text) {
        let hash = 2166136261;
        for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
        return hash >>> 0;
    }
    function makeForm(seed) {
        let state = seed;
        const random = () => { state = (state + 0x6d2b79f5) | 0; let x = Math.imul(state ^ state >>> 15, 1 | state); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; };
        const patterns = [
            [[0,0,0,.62],[.56,.15,.1,.49],[-.44,.36,-.18,.54],[.1,-.5,.15,.48],[-.2,0,.55,.42]],
            [[0,0,0,.56],[.1,.64,0,.49],[-.08,-.64,.1,.50],[.45,.12,-.2,.38],[-.33,-.1,.3,.40]],
            [[0,0,0,.46],[-.7,.1,.12,.58],[.7,-.12,-.1,.58],[-.25,.42,-.28,.43],[.15,-.43,.25,.43]],
            [[0,0,0,.58],[-.54,.35,.1,.54],[.52,-.30,-.10,.51],[-.08,-.48,.35,.42],[.4,.4,-.3,.39]],
            [[0,-.2,0,.50],[-.55,.18,0,.49],[.15,.62,-.1,.48],[.64,.16,.13,.50],[.45,-.5,.12,.38]],
        ];
        const result = new Float32Array(24), yaw = random() * Math.PI * 2, roll = (random() - .5) * 1.3;
        patterns[seed % patterns.length].forEach(([x, y, z, radius], i) => {
            const xx = x * Math.cos(yaw) + z * Math.sin(yaw), zz = z * Math.cos(yaw) - x * Math.sin(yaw);
            result.set([xx * Math.cos(roll) - y * Math.sin(roll), y * Math.cos(roll) + xx * Math.sin(roll), zz, radius * (.92 + random() * .16)], i * 4);
        });
        result.set([.86 + random() * .25, .90 + random() * .28, .90 + random() * .22, random() * Math.PI * 2], 20);
        return result;
    }
    NoctuneScene.define({
        init(api) {
            this.surface = api.createSurface(960, 540);
            this.gl = this.surface.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true, depth: false });
            this.backgroundPhase = 0; this.backgroundPush = 0;
            this.phase = 0; this.follow = [0, 0]; this.pull = 0;
            this.spin = { ready: false, sequence: 0, x: 0, y: 0, yaw: 0, pitch: 0, vx: 0, vy: 0 };
            this.rotationMatrix = new Float32Array([1,0,0,0,1,0,0,0,1]); this.inverseRotation = this.rotationMatrix.slice();
            this.viewBalls = new Float32Array(44);
            this.bass = 0; this.high = 0; this.mid = 0; this.beat = 0; this.mean = 0;
            this.peak = [.22, .18, .12]; this.shape = [0, 0, 0];
            this.balls = new Float32Array(44); this.bridges = new Float32Array(24); this.bodyScale = new Float32Array(3);
            this.dropAxes = new Float32Array(24); this.dropBounds = new Float32Array(24);
            this.core = this.balls.subarray(0, 20); this.drops = this.balls.subarray(20);
            this.form = makeForm(hashText('Mercury Dream')); this.formFrom = this.form.slice(); this.formTo = this.form.slice(); this.morphAge = 4;
            this.rippleTime = 0; this.nextRipple = .4; this.rippleCursor = 0;
            this.ripples = Array.from({ length: 4 }, () => ({ origin: [0, 0, 0], age: 99, amplitude: 0 }));
            this.rippleCenters = new Float32Array(16); this.rippleAmplitudes = new Float32Array(4);
            if (!this.gl) { api.releaseSurface(this.surface); this.surface = null; return; }
            const gl = this.gl;
            try {
                const program = source => {
                    const compile = (type, text) => {
                        const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader);
                        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { const error = gl.getShaderInfoLog(shader); gl.deleteShader(shader); throw Error(error); }
                        return shader;
                    };
                    const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, source), result = gl.createProgram();
                    gl.attachShader(result, vs); gl.attachShader(result, fs); gl.bindAttribLocation(result, 0, 'position'); gl.linkProgram(result);
                    gl.deleteShader(vs); gl.deleteShader(fs);
                    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) { const error = gl.getProgramInfoLog(result); gl.deleteProgram(result); throw Error(error); }
                    return result;
                };
                this.program = program(fragment); this.presentProgram = program(presentFragment);
                this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
                gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
                this.uniforms = Object.fromEntries(['resolution', 'pointer', 'backgroundMotion', 'backgroundStrength', 'worldToModel', 'bodyScale', 'boundsLow', 'boundsHigh', 'rippleAmplitudes', 'clock', 'lightMode', 'energy', 'middle', 'treble', 'beat', 'iridescence', 'attraction', 'glow', 'rippleStrength', 'filmPhase'].map(key => [key, gl.getUniformLocation(this.program, key)]));
                for (const key of ['balls', 'drops', 'bridges', 'dropAxes', 'dropBounds', 'rippleCenters']) this.uniforms[key] = gl.getUniformLocation(this.program, key + '[0]');
                this.texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.texture);
                for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
                for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
                this.framebuffer = gl.createFramebuffer();
                this.presentResolution = gl.getUniformLocation(this.presentProgram, 'inverseResolution');
                gl.useProgram(this.presentProgram); gl.uniform1i(gl.getUniformLocation(this.presentProgram, 'scene'), 0);
                this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
            } catch (_) {
                this.dispose(api); this.gl = null; this.surface = null;
            }
        },
        rotate(frame) {
            const spin = this.spin, drag = frame.pointer?.drag, dt = clamp(frame.dt || 0, 0, .08);
            if (!spin.ready) { spin.ready = true; spin.sequence = drag?.sequence || 0; spin.x = drag?.x || 0; spin.y = drag?.y || 0; }
            if (drag) {
                if (drag.sequence !== spin.sequence) { spin.sequence = drag.sequence; spin.x = 0; spin.y = 0; spin.vx = 0; spin.vy = 0; }
                const dx = drag.x - spin.x, dy = drag.y - spin.y;
                if (!drag.cancelled && (dx || dy)) {
                    const factor = Math.PI * 2 / Math.max(240, Math.min(frame.width, frame.height));
                    spin.yaw += dx * factor; spin.pitch += dy * factor;
                    spin.vx = clamp(dx * factor / Math.max(dt, 1 / 120), -6, 6);
                    spin.vy = clamp(dy * factor / Math.max(dt, 1 / 120), -6, 6);
                } else if (drag.active) { spin.vx *= Math.exp(-dt * 14); spin.vy *= Math.exp(-dt * 14); }
                spin.x = drag.x; spin.y = drag.y;
                if (drag.cancelled) { spin.vx = 0; spin.vy = 0; }
            }
            if (!frame.motion) { spin.vx = 0; spin.vy = 0; }
            else if (!drag?.active) {
                spin.yaw += spin.vx * dt; spin.pitch += spin.vy * dt;
                spin.vx *= Math.exp(-dt * 6); spin.vy *= Math.exp(-dt * 6);
                if (Math.abs(spin.vx) < .005) spin.vx = 0;
                if (Math.abs(spin.vy) < .005) spin.vy = 0;
            }
            spin.yaw %= Math.PI * 2; spin.pitch %= Math.PI * 2;
            const cy = Math.cos(spin.yaw), sy = Math.sin(spin.yaw), cp = Math.cos(spin.pitch), sp = Math.sin(spin.pitch);
            this.rotationMatrix.set([cy,0,-sy,sy*sp,cp,cy*sp,sy*cp,-sp,cy*cp]);
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.inverseRotation[i * 3 + j] = this.rotationMatrix[j * 3 + i];
        },
        spawnRipple(amplitude, lobe) {
            const k = lobe % 5 * 4, ripple = this.ripples[this.rippleCursor++ % 4];
            ripple.origin = [this.balls[k] / this.bodyScale[0], this.balls[k + 1] / this.bodyScale[1], (this.balls[k + 2] + this.balls[k + 3] * .85) / this.bodyScale[2]];
            ripple.age = 0; ripple.amplitude = amplitude;
        },
        render(api, frame) {
            const p = frame.parameters, dt = clamp(frame.dt || 0, 0, .08);
            const light = p.appearance === 'light' || (p.appearance !== 'dark' && frame.appearance?.mode === 'light');
            // A stable fallback on older hosts; appearance is optional in API v2.
            const playing = frame.playback?.playing ?? frame.audio.playing;
            const mix = 1 - Math.exp(-dt * 3);
            this.rotate(frame);
            const level = bands => Math.sqrt(bands.reduce((sum, v) => sum + v * v, 0) / bands.length) * .45 + Math.max(...bands) * .55;
            const bands = [
                api.bandsSource({ count: 12, minHz: 35, maxHz: 220, attack: 35, release: 10 }),
                api.bandsSource({ count: 16, minHz: 220, maxHz: 2400, attack: 30, release: 9 }),
                api.bandsSource({ count: 16, minHz: 2400, maxHz: 16000, attack: 40, release: 12 }),
            ];
            const raw = bands.map(b => frame.audio.enabled ? level(b) : 0);
            const response = raw.map((value, i) => {
                this.peak[i] = Math.max([.22, .18, .12][i], this.peak[i] * Math.exp(-dt * .12), value);
                return Math.pow(clamp(value / this.peak[i], 0, 1), .85);
            });
            const frequencyMix = clamp(frame.audio.frequencyMix ?? p.frequencyMix ?? .6, 0, 1);
            const strength = (p.response ?? 1) * Math.sqrt(frame.audio.intensity ?? 1);
            const smooth = (previous, next) => previous + (next - previous) * (1 - Math.exp(-dt * (next > previous ? 24 : 6)));
            this.bass = smooth(this.bass, response[0] * (1.3 - frequencyMix * .6) * strength);
            this.mid = smooth(this.mid, response[1] * (.6 + frequencyMix * .6) * strength);
            this.high = smooth(this.high, response[2] * (.4 + frequencyMix) * strength);
            const onset = Math.max(0, raw[0] - this.mean - .025) / Math.max(.18, this.peak[0]);
            this.beat = Math.max(this.beat * Math.exp(-dt * 5), clamp(onset * 3, 0, 1) * strength);
            this.mean += (raw[0] - this.mean) * (1 - Math.exp(-dt * 4));
            const track = frame.playback?.title ? `${frame.playback.title}\n${frame.playback.artist || ''}` : null;
            if (track && track !== this.track) {
                this.track = track; this.formFrom = this.form.slice(); this.formTo = makeForm(hashText(track)); this.morphAge = 0;
                this.pendingSplash = true; this.peak = [.22, .18, .12]; this.mean = 0;
            }
            if (frame.motion) {
                this.phase += dt * (p.flow ?? .65) * (playing ? 1 : .22);
                this.backgroundPhase += dt * (this.bass * .09 + this.beat * .22);
                this.backgroundPush += (clamp(this.bass * .45 + this.beat * .7, 0, 1.5) - this.backgroundPush) * (1 - Math.exp(-dt * 4));
                this.shape = [clamp(this.bass, 0, 1.8), clamp(this.mid, 0, 1.8), clamp(this.beat, 0, 1.5)];
                if (!frame.pointer?.drag?.active) {
                    const pointer = frame.pointer?.active && p.cursor !== false ? frame.pointer : { x: 0, y: 0 };
                    this.follow[0] += (pointer.x * frame.width / frame.height * 1.025 - this.follow[0]) * mix;
                    this.follow[1] += (-pointer.y * 1.025 - this.follow[1]) * mix;
                    this.pull += ((frame.pointer?.active && p.cursor !== false ? 1 : 0) - this.pull) * mix;
                }
                this.morphAge = Math.min(4, this.morphAge + dt);
                const morph = smoothstep(0, 4, this.morphAge);
                for (let i = 0; i < this.form.length; i++) this.form[i] = this.formFrom[i] + (this.formTo[i] - this.formFrom[i]) * morph;
                this.rippleTime += dt;
                for (const ripple of this.ripples) ripple.age += dt;
            }
            const [bass, mid, beat] = this.shape, t = this.phase;
            const dilation = 1 + bass * .10 + beat * .09;
            for (let i = 0; i < 3; i++) this.bodyScale[i] = this.form[20 + i] * (1 + .035 * Math.sin(t * .6 + i * 2));
            for (let i = 0; i < 5; i++) {
                const k = i * 4;
                const twist = t * .16 + Math.sin(t * .19) * .14;
                const x = this.form[k], z = this.form[k + 2];
                this.balls[k] = (x * Math.cos(twist) + z * Math.sin(twist)) * (1 + bass * .12) + .045 * Math.sin(t * .7 + i * 2.4) + this.follow[0] * this.pull * .09;
                this.balls[k + 1] = this.form[k + 1] * (1 + mid * .12) + .055 * Math.sin(t * .63 + i * 2.1);
                this.balls[k + 2] = z * Math.cos(twist) - x * Math.sin(twist) + .045 * Math.cos(t * .55 + i * 1.9);
                this.balls[k + 3] = this.form[k + 3] * dilation * (1 + .055 * Math.sin(t * .8 + i));
            }
            for (let i = 0; i < 6; i++) {
                const parent = ((i + 1) % 5) * 4, k = (i + 5) * 4, bridge = i * 4;
                const cycle = ((t * (.065 + i * .004) + i * .161) % 1 + 1) % 1;
                const release = smoothstep(.08, .38, cycle) * (1 - smoothstep(.70, .96, cycle));
                const angle = t * (.18 + i * .018) + i * 2.399 + this.form[23] * .18;
                const elevation = Math.sin(t * .23 + i * 1.7) * .65;
                const direction = [Math.cos(angle) * Math.cos(elevation), Math.sin(elevation), Math.sin(angle) * Math.cos(elevation)];
                for (let j = 0; j < 3; j++) direction[j] = direction[j] * .55 + this.balls[parent + j] * .9;
                const directionLength = Math.hypot(...direction);
                for (let j = 0; j < 3; j++) direction[j] /= Math.max(.001, directionLength);
                const radius = [.09, .16, .12, .21, .11, .18][i] * (.78 + .22 * Math.sin(Math.PI * cycle)) * (1 + bass * .16 + beat * .08);
                const separation = this.balls[parent + 3] * .64 + radius * .2 + release * (1.0 + .22 * Math.sin(i * 2.1));
                for (let j = 0; j < 3; j++) {
                    this.balls[k + j] = this.balls[parent + j] + direction[j] * separation;
                    this.bridges[bridge + j] = this.balls[parent + j] + direction[j] * this.balls[parent + 3] * .42;
                }
                this.balls[k + 3] = radius;
                this.bridges[bridge + 3] = radius * .62 * (1 - smoothstep(.20, .64, release));
                const stretch = 1.08 + Math.min(1, this.bridges[bridge + 3] / radius) * .8;
                this.dropAxes.set([...direction, 1 - 1 / stretch], bridge);
                const connected = this.bridges[bridge + 3] > .003;
                for (let j = 0; j < 3; j++) this.dropBounds[bridge + j] = connected ? (this.balls[k + j] + this.bridges[bridge + j]) / 2 : this.balls[k + j];
                this.dropBounds[bridge + 3] = radius * stretch + (connected ? Math.hypot(...direction.map((_, j) => this.balls[k + j] - this.bridges[bridge + j])) / 2 : 0);
            }
            if (frame.motion) {
                if (this.pendingSplash) { this.spawnRipple(.95, 0); this.pendingSplash = false; }
                if (this.rippleTime >= this.nextRipple && (mid > .12 || this.high > .20 || beat > .3)) {
                    this.spawnRipple(clamp(.28 + mid * .42 + this.high * .18 + beat * .2, 0, 1), this.rippleCursor * 2);
                    this.nextRipple = this.rippleTime + .48 + .18 / (1 + mid);
                }
            }
            for (let i = 0; i < 4; i++) {
                const ripple = this.ripples[i];
                this.rippleCenters.set([...ripple.origin, ripple.age], i * 4);
                this.rippleAmplitudes[i] = ripple.age < 4 ? ripple.amplitude : 0;
            }
            if (this.gl?.isContextLost()) { this.dispose(api); this.gl = null; this.surface = null; }
            const gl = this.gl;
            if (gl) {
                // FullHD is native in balanced mode; high adds 1.5x supersampling.
                // Every profile also receives edge-aware antialiasing in a second pass.
                const detail = p.detail || 'balanced';
                const limit = Math.min(this.maxTextureSize, { low: 1280, balanced: 2560, high: 3840 }[detail] || 2560);
                const ratio = detail === 'low' ? 1 : Math.max(detail === 'high' ? 1.5 : 1, Math.min(frame.dpr || 1, 1.5));
                const scale = Math.min(ratio, limit / Math.max(frame.width, frame.height));
                const width = Math.max(1, Math.round(frame.width * scale)), height = Math.max(1, Math.round(frame.height * scale));
                if (this.surface.width !== width || this.surface.height !== height) {
                    this.surface.width = width; this.surface.height = height;
                }
                if (this.textureWidth !== width || this.textureHeight !== height) {
                    gl.bindTexture(gl.TEXTURE_2D, this.texture);
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
                    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
                    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Mercury render target is unavailable');
                    this.textureWidth = width; this.textureHeight = height;
                }
                gl.viewport(0, 0, width, height); gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer); gl.useProgram(this.program);
                // The input texture is not sampled by the scene program.
                gl.bindTexture(gl.TEXTURE_2D, null);
                gl.uniform2f(this.uniforms.backgroundMotion, this.backgroundPhase, this.backgroundPush);
                gl.uniform1f(this.uniforms.backgroundStrength, p.backgroundWaves ?? .65);
                gl.uniform2f(this.uniforms.resolution, width, height); gl.uniform2f(this.uniforms.pointer, ...this.follow);
                gl.uniform3fv(this.uniforms.bodyScale, this.bodyScale); gl.uniformMatrix3fv(this.uniforms.worldToModel, false, this.inverseRotation);
                gl.uniform4fv(this.uniforms.balls, this.core); gl.uniform4fv(this.uniforms.drops, this.drops); gl.uniform4fv(this.uniforms.bridges, this.bridges);
                gl.uniform4fv(this.uniforms.dropAxes, this.dropAxes); gl.uniform4fv(this.uniforms.dropBounds, this.dropBounds);
                gl.uniform4fv(this.uniforms.rippleCenters, this.rippleCenters); gl.uniform4fv(this.uniforms.rippleAmplitudes, this.rippleAmplitudes);
                const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
                for (let i = 0; i < 11; i++) {
                    const k = i * 4;
                    for (let j = 0; j < 3; j++) {
                        low[j] = Math.min(low[j], (this.balls[k + j] - this.balls[k + 3] * 1.7) / this.bodyScale[j] - .14);
                        high[j] = Math.max(high[j], (this.balls[k + j] + this.balls[k + 3] * 1.7) / this.bodyScale[j] + .14);
                    }
                }
                const rotatedLow = [Infinity, Infinity, Infinity], rotatedHigh = [-Infinity, -Infinity, -Infinity], r = this.rotationMatrix;
                for (let mask = 0; mask < 8; mask++) {
                    const point = [mask & 1 ? high[0] : low[0], mask & 2 ? high[1] : low[1], mask & 4 ? high[2] : low[2]];
                    for (let j = 0; j < 3; j++) {
                        const value = r[j] * point[0] + r[j + 3] * point[1] + r[j + 6] * point[2];
                        rotatedLow[j] = Math.min(rotatedLow[j], value); rotatedHigh[j] = Math.max(rotatedHigh[j], value);
                    }
                }
                gl.uniform3fv(this.uniforms.boundsLow, rotatedLow); gl.uniform3fv(this.uniforms.boundsHigh, rotatedHigh);
                const values = { clock: this.phase, lightMode: light ? 1 : 0, energy: bass, middle: mid, beat, treble: this.high, iridescence: p.iridescence ?? .65, attraction: this.pull, glow: frame.lighting?.intensity ?? 1, rippleStrength: p.ripples ?? 1, filmPhase: this.form[23] };
                for (const [key, value] of Object.entries(values)) gl.uniform1f(this.uniforms[key], value);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(this.presentProgram); gl.bindTexture(gl.TEXTURE_2D, this.texture);
                gl.uniform2f(this.presentResolution, 1 / width, 1 / height); gl.drawArrays(gl.TRIANGLES, 0, 6);
                const c = api.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
                c.drawImage(this.surface, 0, 0, api.canvas.width, api.canvas.height); c.restore();
            } else this.fallback(api, light, p);
        },
        fallback(api, light, p) {
            // Canvas fallback keeps the theme useful on machines with WebGL disabled.
            const c = api.ctx, w = api.width, h = api.height, t = this.phase;
            c.fillStyle = light ? '#edf0f3' : '#080b12'; c.fillRect(0, 0, w, h);
            c.save();
            const waveTime = t * .24 + this.backgroundPhase, push = this.backgroundPush;
            for (let layer = 0; layer < 4; layer++) {
                const center = h * (.5 - (layer - 1.5) * .24 + .08 * push);
                const width = h * (.065 + layer * .017 + push * .022);
                const veil = c.createLinearGradient(0, center - h * .3, 0, center + h * .3);
                veil.addColorStop(0, '#00000000'); veil.addColorStop(.5, light ? '#4d6176' : '#426b99'); veil.addColorStop(1, '#00000000');
                c.strokeStyle = veil; c.globalAlpha = (p.backgroundWaves ?? .65) * (.18 + push * .08) * (light ? 1.65 : 1); c.lineWidth = width * 2.5;
                c.beginPath();
                for (let x = 0; x <= w + 8; x += 8) {
                    const sx = (x / w - .5) * w / h + .12 * push;
                    const crest = Math.sin(sx * (1.9 + layer * .24) + waveTime * (.6 + layer * .13) + layer * 1.7) * (.11 + layer * .025) + Math.sin(sx * .73 - waveTime * .38 + layer) * .12;
                    const y = center - crest * h;
                    if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
                }
                c.stroke();
            }
            c.restore();
            c.save(); c.translate(w * .5, h * .79); c.scale(1, .24);
            const floor = c.createRadialGradient(0, 0, 1, 0, 0, h * .5);
            floor.addColorStop(0, light ? '#76829650' : '#54688730'); floor.addColorStop(1, '#00000000');
            c.fillStyle = floor; c.fillRect(-h * .6, -h * .6, h * 1.2, h * 1.2); c.restore();
            const r = this.rotationMatrix, view = this.viewBalls;
            for (let i = 0; i < 11; i++) {
                const k = i * 4, x = this.balls[k] / this.bodyScale[0], y = this.balls[k + 1] / this.bodyScale[1], z = this.balls[k + 2] / this.bodyScale[2];
                for (let j = 0; j < 3; j++) view[k + j] = r[j] * x + r[j + 3] * y + r[j + 6] * z;
            }
            const order = Array.from({ length: 11 }, (_, i) => i).sort((a, b) => view[a * 4 + 2] - view[b * 4 + 2]);
            for (const i of order) {
                const k = i * 4, scale = h * 1.175 / (4.7 - view[k + 2]);
                const x = w * .5 + view[k] * scale, y = h * .48 - view[k + 1] * scale;
                const radius = this.balls[k + 3] * scale;
                c.save(); c.translate(x, y); c.scale(1.09, .94);
                c.beginPath(); c.arc(0, 0, radius, 0, Math.PI * 2); c.clip();
                const g = c.createRadialGradient(-radius * .35, -radius * .4, radius * .03, 0, 0, radius * 1.2);
                const colors = light ? ['#ffffff', '#b9c9d4', '#627283', '#e7f2f5', '#50576b', '#a8adbc', '#596271'] : ['#f3fcff', '#9caebb', '#202936', '#b9d9e3', '#0d1523', '#72798c', '#1d2131'];
                [0, .18, .42, .55, .68, .88, 1].forEach((stop, k) => g.addColorStop(stop, colors[k]));
                c.fillStyle = g; c.fillRect(-radius, -radius, radius * 2, radius * 2);
                c.rotate(-.5 + Math.sin(t * .15) * .2);
                c.globalAlpha = clamp((.18 + this.high * .35) * api.glowIntensity, 0, 1);
                c.strokeStyle = '#f1faff'; c.lineWidth = radius * .07; c.beginPath(); c.ellipse(-radius * .2, -radius * .3, radius * .7, radius * .16, 0, 0, Math.PI * 2); c.stroke();
                c.globalAlpha = (p.iridescence ?? .65) * .3; c.strokeStyle = i % 2 ? '#6fe9d0' : '#b99bea'; c.lineWidth = radius * .05;
                c.beginPath(); c.arc(0, 0, radius * .97, .3, 2.8); c.stroke(); c.restore();
            }
        },
        dispose(api) {
            if (this.gl) {
                const gl = this.gl;
                gl.deleteBuffer(this.buffer); gl.deleteProgram(this.program); gl.deleteProgram(this.presentProgram);
                gl.deleteTexture(this.texture); gl.deleteFramebuffer(this.framebuffer); gl.getExtension('WEBGL_lose_context')?.loseContext();
            }
            if (this.surface) api.releaseSurface(this.surface);
        },
    });
})();
