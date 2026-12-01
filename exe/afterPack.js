// 리눅스에서 wine 없이 안쪽 exe 아이콘·정보 바꾸기
const fs=require('fs'),path=require('path');
module.exports=async(ctx)=>{
  if(ctx.electronPlatformName!=='win32')return;
  const ResEdit=await import('resedit'); const PE=await import('pe-library');
  const exe=path.join(ctx.appOutDir,ctx.packager.appInfo.productFilename+'.exe');
  const e=PE.NtExecutable.from(fs.readFileSync(exe),{ignoreCert:true});
  const res=PE.NtExecutableResource.from(e);
  const ico=ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname,'build','icon.ico')));
  const groups=ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const id=groups.length?groups[0].id:1, lang=groups.length?groups[0].lang:1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,ico.icons.map(i=>i.data));
  const vi=ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if(vi){vi.setStringValues({lang:1033,codepage:1200},{ProductName:'엠보드 업무도구',FileDescription:'엠보드 업무도구',CompanyName:'엠보드',LegalCopyright:'',InternalName:'MboardTool',OriginalFilename:'MboardTool.exe'});vi.outputToResourceEntries(res.entries);}
  res.outputResource(e);
  fs.writeFileSync(exe,Buffer.from(e.generate()));
  console.log('  • icon set',exe);
};
