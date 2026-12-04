import {spawnSync} from 'node:child_process';
const suites=['pickup-projection','stock-allocation','workspace-policy','route-planning','operational-alerts','service-routine','operational-projection','ledger-corrections','advanced-operations','runTests'];
let failed=0;
for(const suite of suites){
 const result=spawnSync(process.execPath,['--experimental-transform-types','tests/'+suite+'.ts'],{stdio:'inherit'});
 if(result.status!==0){failed++;console.error('FAILED: '+suite+(result.error?' '+result.error.message:''));}
}
console.log('Domain/repository suites: '+(suites.length-failed)+'/'+suites.length+' passed');
process.exitCode=failed?1:0;
