const [path, pattern, around = '120'] = process.argv.slice(2)
const text = await (await fetch(`http://localhost:5199${path}`)).text()
for (const hit of text.matchAll(new RegExp(pattern, 'g'))) console.log(JSON.stringify(text.slice(Math.max(0, hit.index - 30), hit.index + Number(around))))
