import {createCredProSandbox,sandboxItems,type SandboxItem} from '../modules/vehicles/infrastructure/credpro-sandbox.ts';

async function main() {
  const [command,itemArg,fixture,idArg] = process.argv.slice(2);
  const client = createCredProSandbox();
  if (command === 'catalog') {
    console.log(JSON.stringify(await client.catalog(),null,2));
    return;
  }
  if ((fixture !== 'positive' && fixture !== 'negative') ||
      (command !== 'vehicle' && !sandboxItems.includes(itemArg as SandboxItem))) throw Error('INVALID_ARGUMENTS');
  const item = itemArg as SandboxItem;
  if (command === 'vehicle') console.log(JSON.stringify(await client.vehicle(fixture)));
  else if (command === 'start') console.log(JSON.stringify({sandbox:true,id:await client.start(item,fixture)}));
  else if (command === 'status') console.log(JSON.stringify(await client.status(Number(idArg),item,fixture)));
  else throw Error('INVALID_ARGUMENTS');
}

main().catch(()=>{
  console.error('Discovery indisponível. Confira o modo sandbox, a credencial de teste e os argumentos.');
  process.exitCode = 1;
});
