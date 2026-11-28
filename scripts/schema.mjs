import fs from 'node:fs';
import {createClient} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
const client=createClient({chain:studionet});
const schema=await client.getContractSchemaForCode(fs.readFileSync('contracts/invoice_match.py','utf8'));
fs.mkdirSync('evidence',{recursive:true});
fs.writeFileSync('evidence/schema.json',JSON.stringify(schema,null,2)+'\n');
console.log('GenVM schema retrieved. This does not prove runtime or consensus success.');
console.log(JSON.stringify(schema,null,2));
