// Static terrain renderer. Reconstruct world-aligned coastlines from the same
// bank grid and seeded noise as terrain_detail.py, off the main thread.
const cache=new Map()
async function pixels(key,blob){
 if(!cache.has(key)){
  if(cache.size>=5)cache.delete(cache.keys().next().value)
  cache.set(key,createImageBitmap(blob).then(im=>{
   const ctx=new OffscreenCanvas(im.width,im.height).getContext('2d')
   ctx.drawImage(im,0,0)
   im.close()
   const {width,height}=ctx.canvas
   return ctx.getImageData(0,0,width,height)
  }))
 }
 return cache.get(key)
}
const clamp=t=>Math.min(1,Math.max(0,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const lerp=(a,b,t)=>a+(b-a)*t
function random(i,j,s){
 let k=Math.imul(i,0x1f123bb5)+Math.imul(j,0x54c73121)+s
 k=Math.imul(k^(k>>>16),0x7feb352d)
 k=Math.imul(k^(k>>>15),0x846ca68b)
 return ((k^(k>>>16))>>>0)/2147483648-1
}
function noise(x,y,k){
 const s=731+97*k
 x=x*2**k+.017*s;y=y*2**k+.031*s
 const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j)
 return lerp(lerp(random(i,j,s),random(i+1,j,s),u),lerp(random(i,j+1,s),random(i+1,j+1,s),u),v)
}
function axis(v){
 const t=v-.5-Math.floor(v-.5)
 return [-.5*t*(1-t)**2,1-2.5*t*t+1.5*t**3,.5*t+2*t*t-1.5*t**3,-.5*t*t*(1-t)]
}
function sample(grid,x,y,level){
 const W=grid.width/2,H=grid.height,d=grid.data
 const a=axis(x),b=axis(y),l=Math.floor(x-.5)-1,t=Math.floor(y-.5)-1
 let bank=0,h=0,g=0,deep=0
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const p=4*(Math.max(0,Math.min(H-1,t+j))*2*W+Math.max(0,Math.min(W-1,l+i))),q=p+W*4
  const f=a[i]*b[j]
  h+=f*((d[p]<<8)+d[p+1]-10000)
  bank+=f*((d[q]<<8)+d[q+1]-32768)/256
  g+=f*d[p+2]/255
  deep+=f*d[q+2]/255
 }
 let ridge=0,rough=0
 for(let k=-4;k<=level;k++){
  const n=noise(x,y,k)
  if(k>=0)bank+=n*.167*.555**k
  ridge+=(.53-Math.abs(n))*.073*.68**(k+3)
  rough+=n*.70**(k+4)
 }
 const base=clamp(h/5500)
 const z=clamp(base+Math.min(1,base*2+.13)*ridge+.027*rough)
 return [bank,z,g,deep,h+(z-base)*2050]
}
const colors=[[0,105,166,123],[200,164,194,128],[500,209,206,136],[1000,217,179,118],[2000,182,125,86],[3500,128,87,73],[5000,183,173,176],[6500,246,247,255]]
function tile(grid,plate,{tile:[level,col,row],tint}){
 const canvas=new OffscreenCanvas(512,512),ctx=canvas.getContext('2d')
 const image=ctx.createImageData(512,512),out=image.data
 const s=2**level,x0=col*512,y0=row*512
 const step=level<3?2:4,N=512/step+3
 const values=[]
 for(let j=-1;j<N-1;j++)for(let i=-1;i<N-1;i++){
  values.push(sample(grid,(x0+i*step+.5)/s,(y0+j*step+.5)/s,level))
 }
 const light=values.map((v,i)=>{
  if(i<N||i>=values.length-N)return 0
  const slope=(values[i+1][1]-values[i-1][1])*.8+values[i+N][1]-values[i-N][1]
  return Math.tanh(slope*Math.min(1700,16*s**.66)/(step*2))*28
 })
 const rgb=new Float32Array(N*N*3)
 for(let i=0;i<values.length;i++){
  const [d,e,g,deep,h]=values[i],r=clamp(e*1.45),veg=clamp(g*.9+.15)*(1-r)
  const earth=[146-61*veg+4*e,158-13*veg-31*e,97-17*veg-21*e]
  const rock=[156-65*e,127-64*e,82-40*e]
  const coast=smooth(.5+d*s),sea=clamp(.5*deep-.5*d/18),shelf=1-clamp(-d/3)
  let j=1
  while(j<colors.length-1&&h>colors[j][0])j++
  const a=colors[j-1],b=colors[j],u=clamp((h-a[0])/(b[0]-a[0]))
  const x=(x0+(i%N-1)*step+.5)/s-.5,y=(y0+(Math.floor(i/N)-1)*step+.5)/s-.5
  for(let k=0;k<3;k++){
   if(plate){
    const px=Math.max(0,Math.min(plate.width-1,x)),py=Math.max(0,Math.min(plate.height-1,y))
    const p=(Math.floor(py)*plate.width+Math.floor(px))*4+k
    const dx=px<plate.width-1?4:0,dy=py<plate.height-1?plate.width*4:0
    const row=offset=>lerp(plate.data[p+offset],plate.data[p+offset+dx],px%1)
    rgb[i*3+k]=lerp(row(0),row(dy),py%1)+light[i]*.42
   }else{
    const water=lerp(lerp([36,128,177][k],[11,68,129][k],sea),[91,179,192][k],shelf*.65)
    const land=tint?lerp(a[k+1],b[k+1],u):lerp(earth[k],rock[k],r)
    rgb[i*3+k]=lerp(water,land+light[i],coast)
   }
  }
 }
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const p=4*(y*512+x),i=((1+Math.floor(y/step))*N+1+Math.floor(x/step))*3
  const u=x%step/step,v=y%step/step,grain=level>3?random(x+x0,y+y0,level)*3:0
  for(let k=0;k<3;k++){
   const a=i+k,b=a+N*3
   out[p+k]=lerp(lerp(rgb[a],rgb[a+3],u),lerp(rgb[b],rgb[b+3],u),v)+grain
  }
  out[p+3]=255
 }
 ctx.putImageData(image,0,0)
 return canvas.convertToBlob({type:'image/webp',quality:.94})
}
self.onmessage=async({data:{id,prefix,fields,plate,request}})=>{
 try{
  const grid=await pixels(prefix,fields)
  let value
  if(request.tile)value=await tile(grid,plate&&await pixels(prefix+request.style,plate),request)
  else{
   const [bank,h]=sample(grid,request.x,request.y,16)
   value={terrain:bank<0?'水域':['平地','丘陵','山地','高山'][Math.min(3,Math.floor(h*4+.35))]}
  }
  self.postMessage({id,value})
 }catch(e){self.postMessage({id,error:e.message})}
}
