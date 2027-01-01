import nn from './pose-model.json'

// Match the training feature order: silhouette half-widths at 24 heights,
// aggregated across front/back, diagonals and both profiles.
export function predict(obs,h){
 let features=[]
 for(const group of [[0,4],[1,3,5,7],[2,6]]){
  for(let i=0;i<24;i++){
   let widths=group.map(d=>{
    const o=obs[d],y=(1-(i+.5)/24)*h
    let l=h,r=-h
    for(let u=-h;u<h;u++)if(o.pixel(u+.5,y)>=0){l=Math.min(l,u);r=Math.max(r,u)}
    return Math.max(0,r-l+1)/(2*h)
   }).sort((a,b)=>a-b)
   features.push((widths[group.length/2-1]+widths[group.length/2])/2)
  }
 }
 let a=features.map((v,i)=>Math.max(-3,Math.min(3,(v-nn.x[i])/nn.xs[i])))
 nn.layers.forEach(({w,b},i)=>{
  a=w.map((row,j)=>{
   const y=row.reduce((acc,k,q)=>acc+k*a[q],b[j])
   return i===nn.layers.length-1?y:Math.max(y,0)
  })
 })
 return a.map((v,i)=>v*nn.ys[i]+nn.y[i])
}
