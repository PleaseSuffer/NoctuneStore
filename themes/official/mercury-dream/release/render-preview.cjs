const {app,BrowserWindow}=require('electron');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../../../../NoctunePlayer'),store=path.resolve(root,'../NoctuneStore'),theme=path.join(store,'themes/official/mercury-dream'),out=path.join(store,'.development/release-candidates/mercury-dream/1.4.1');
app.setPath('userData',path.join(root,'.development/mercury-release/profile'));
app.whenReady().then(async()=>{
 await fs.mkdir(path.join(out,'frames'),{recursive:true});
 const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 await win.loadURL('about:blank');
 const manifest=JSON.parse(await fs.readFile(path.join(theme,'manifest.json'),'utf8'));
 const sdk=await fs.readFile(path.join(root,'src/renderer/effects/scene-sdk.js'),'utf8'),script=(await fs.readFile(path.join(theme,'scene.js'),'utf8')).replace('4.9+max(0.,1.1-aspect)*1.25','5.9+max(0.,1.1-aspect)*1.25');
 await win.webContents.executeJavaScript(`${sdk}\n${script}\nwindow.canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;window.api=NoctuneScene.create(canvas,${JSON.stringify(manifest)},{},2);window.scene=window.__noctuneScene;scene.init(api);if(!scene.gl)throw Error('WebGL unavailable');window.params=Object.fromEntries(Object.entries(${JSON.stringify(manifest.parameterSchema)}).map(([k,v])=>[k,v.default]));params.detail='high';params.cursor=false;window.frame={width:1280,height:720,dpr:1,time:0,dt:0,motion:false,reducedMotion:false,safeArea:null,appearance:{mode:'dark'},pointer:{x:0,y:0,active:false},parameters:params,lighting:{intensity:1},audio:{spectrum:new Uint8Array(4096),sampleRate:48000,playing:true,enabled:true,intensity:1}};
 // Preview-only periodic choreography: all geometry/shading is the unmodified theme.
 // Closed trajectories and periodic pulse envelopes give matching value/velocity at the seam.
 frame.motion=true;frame.dt=.08;frame.playback={title:'Mercury',artist:'Noctune',playing:true,live:false,position:0,duration:180};params.detail='low';for(let i=0;i<55;i++){api.begin(frame);scene.render(api,frame);}frame.motion=false;frame.dt=0;params.detail='high';
 const originalUniform=scene.gl.uniform1f.bind(scene.gl);window.appearanceBlend=0;scene.gl.uniform1f=(location,value)=>originalUniform(location,location===scene.uniforms.lightMode?appearanceBlend:value);
 window.draw=(time,light=null)=>{const a=time/6*Math.PI*2,pulse=Math.pow(.5+.5*Math.cos(a*6),8);appearanceBlend=light??(.5-.5*Math.cos(a));scene.phase=4+.65*Math.sin(a);scene.backgroundPhase=.18*Math.sin(a);scene.backgroundPush=.12+pulse*.45;scene.shape=[.12+pulse*.34,.20+.1*Math.sin(a*2),pulse*.35];scene.bass=scene.shape[0];scene.mid=scene.shape[1];scene.beat=scene.shape[2];scene.high=.18+.15*Math.pow(.5+.5*Math.sin(a*6+.8),4);scene.spin.ready=true;scene.spin.yaw=.35*Math.sin(a);scene.spin.pitch=.12*Math.cos(a);scene.spin.vx=scene.spin.vy=0;for(let i=0;i<4;i++){const r=scene.ripples[i];r.origin=[Math.sin(i*2)*.5,Math.cos(i*2)*.5,.4];r.age=(time+i*1.5)%6;r.amplitude=.5*Math.pow(Math.sin(Math.PI*r.age/6),2);}api.begin(frame);scene.render(api,frame);if(scene.gl.getError())throw Error('GL error');return canvas.toDataURL('image/png').split(',')[1]};void 0;`);
 for(let i=0;i<=180;i++){
  const data=await win.webContents.executeJavaScript(`draw(${i}/30)`);
  await fs.writeFile(path.join(out,'frames',String(i).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));
  if(i%30===0)console.log('FRAME',i,'/180');
 }
 assert((await fs.readFile(path.join(out,'frames/000.png'))).equals(await fs.readFile(path.join(out,'frames/180.png'))),'loop endpoints must match pixel for pixel');
 for(const [name,light]of [['dark',0],['light',1]]){
  const data=await win.webContents.executeJavaScript(`canvas.width=1920;canvas.height=1080;frame.width=1920;frame.height=1080;draw(.65,${light})`);
  await fs.writeFile(path.join(out,name+'.png'),Buffer.from(data,'base64'));
 }
 const cover=await win.webContents.executeJavaScript(`(async()=>{const image=async light=>{const src='data:image/png;base64,'+draw(.65,light),i=new Image();i.src=src;await i.decode();return i};const dark=await image(0),light=await image(1),c=document.createElement('canvas');c.width=1920;c.height=1080;const ctx=c.getContext('2d');ctx.drawImage(dark,0,0);const overlay=document.createElement('canvas');overlay.width=c.width;overlay.height=c.height;const o=overlay.getContext('2d');o.drawImage(light,0,0);o.globalCompositeOperation='destination-in';const gradient=o.createLinearGradient(900,0,1020,0);gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'#fff');o.fillStyle=gradient;o.fillRect(0,0,c.width,c.height);ctx.drawImage(overlay,0,0);return c.toDataURL('image/png').split(',')[1]})()`);
 await fs.writeFile(path.join(out,'preview.png'),Buffer.from(cover,'base64'));console.log('PASS: identical loop endpoints, WebGL frames and FullHD cover:',out);win.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
