js="\n".join(open(f).read() for f in ['core.js','body.js','look.js','head.js','clothes.js','motion.js','motion2.js','paint.js','people.js','gesture.js','lod.js'])
places="const Places = (() => {\n"+"\n".join(open(f).read() for f in ['pkit.js','pfix.js','pbuild.js','pfar.js','pworld.js'])+"\n})();\n"
js+="\n"+places+open('main.js').read()
js=js.replace('/*PLAY*/',open('play.js').read())
open('index.html','w').write(open('page.html').read().replace('/*CODE*/',js))
