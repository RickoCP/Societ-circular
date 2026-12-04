export function csvCell(value:unknown):string{
 let text=value===undefined||value===null?'':String(value);
 if(typeof value!=='number'&&/^[\s\uFEFF]*[=+\-@]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}
export function rowsToCsv(rows:Record<string,unknown>[],columns:string[]):string{
 return '\uFEFF'+[columns.map(csvCell).join(','),...rows.map(r=>columns.map(c=>csvCell(r[c])).join(','))].join('\r\n');
}
