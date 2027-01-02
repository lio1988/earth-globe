const fs=require('node:fs'),validator=require('gltf-validator');
const file='city-aristo.glb';
validator.validateBytes(new Uint8Array(fs.readFileSync('local-kit/'+file)),{uri:file,maxIssues:30}).then(report=>{
 fs.writeFileSync('local-kit/validation-aristo.json',JSON.stringify(report,null,2));
 console.log(report.issues.numErrors,report.issues.numWarnings,report.issues.numInfos,report.info.totalTriangleCount);
 if(report.issues.numErrors||report.issues.numWarnings)process.exitCode=1;
});
