const fs=require('fs'),path=require('path')
const root=process.argv[2]
const roster=['Nox','Chevalier'].map(name=>{
 const moves=['Marche','Course','Repos','Saut','Salut']
 const images=moves.map(m=>'data:image/png;base64,'+fs.readFileSync(path.join(root,name+m+'-source.png')).toString('base64'))
 return {name,moves,images,fps:8}
})
fs.writeFileSync(path.join(root,'Clairiere.html'),fs.readFileSync('playground.html','utf8').replace('__CAST__',()=>JSON.stringify(roster)))
