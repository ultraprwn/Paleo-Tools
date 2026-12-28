const {app,BrowserWindow,Menu,shell} = require("electron");
const path = require("node:path");

app.whenReady().then(()=>{
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({width:760,height:900,minWidth:380,backgroundColor:"#111418",title:"Paleo Tools"});
  win.webContents.setWindowOpenHandler(({url})=>{
    if(url.startsWith("https:"))
      shell.openExternal(url);
    return {action:"deny"};
  });
  win.loadFile(path.join(__dirname,"..","dist","index.html"));
});
app.on("window-all-closed",()=>app.quit());
