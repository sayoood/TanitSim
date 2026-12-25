// Style of the scenario editor, injected as a <style> element by scenario-ui.js.
export const css=`
.scEd{position:fixed;inset:0;z-index:60;background:#0d1216;color:#f6f8fa;font:13px/1.4 'Segoe UI',Arial,sans-serif;display:grid;grid-template-rows:48px 1fr 150px;grid-template-columns:244px 1fr 300px;user-select:none;touch-action:none}
.scEd[hidden],.scEd [hidden]{display:none!important}
.scEd .left>*,.scEd .right>*{flex:0 0 auto}
.scEd *{box-sizing:border-box}
.scEd button,.scEd select,.scEd input,.scEd textarea{font:inherit;color:inherit}
.scEd button{border:0;background:#ffffff0f;min-height:32px;padding:5px 10px;border-radius:7px;cursor:pointer;white-space:nowrap;font-weight:550;display:inline-flex;align-items:center;gap:6px;justify-content:center}
.scEd button:hover{background:#ffffff1c}.scEd button:active{background:#ffffff2e}
.scEd button.on{background:#62f1d02b;color:#62f1d0}
.scEd button.go{background:#62f1d0;color:#07201a}.scEd button.go:hover{background:#8ff7df}
.scEd button.warn{color:#ffb86a}
.scEd button:disabled{opacity:.4;cursor:default}
.scEd button:focus-visible,.scEd select:focus-visible,.scEd input:focus-visible,.scEd textarea:focus-visible{outline:2px solid #62f1d0;outline-offset:1px}
.scEd input,.scEd select,.scEd textarea{background:#1a2229;border:1px solid #ffffff1c;border-radius:6px;padding:4px 7px;min-height:30px;min-width:0;user-select:text}
.scEd input[type=checkbox]{min-height:0;width:16px;height:16px;accent-color:#62f1d0}
.scEd input[type=range]{padding:0;accent-color:#62f1d0}
.scEd .top{grid-column:1/4;display:flex;align-items:center;gap:6px;padding:0 10px;background:#101519;border-bottom:1px solid #ffffff12;overflow:hidden}
.scEd .top strong{font-size:15px;letter-spacing:-.2px;margin-right:6px;color:#62f1d0}
.scEd .top .sp{flex:1}
.scEd .top .sep{width:1px;height:22px;background:#ffffff2a;margin:0 4px}
.scEd .left,.scEd .right{background:#11171c;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:0}
.scEd .left{border-right:1px solid #ffffff12}.scEd .right{border-left:1px solid #ffffff12}
.scEd h4{margin:6px 0 2px;font-size:11px;text-transform:uppercase;letter-spacing:.7px;color:#8fa0ab;font-weight:650}
.scEd .center{position:relative;overflow:hidden;background:#0a0e11;min-width:0}
.scEd canvas.map{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair}
.scEd .floatbar{position:absolute;left:10px;top:10px;display:flex;flex-direction:column;gap:4px;background:#101519e6;padding:5px;border-radius:10px;border:1px solid #ffffff14}
.scEd .floatbar button{width:36px;height:36px;padding:0;font-size:16px}
.scEd .floatbar button[title]::after{content:none}
.scEd .zoombar{position:absolute;right:10px;top:10px;display:flex;gap:4px;background:#101519e6;padding:5px;border-radius:10px;border:1px solid #ffffff14}
.scEd .zoombar button{min-width:34px}
.scEd .layers{position:absolute;right:10px;top:58px;background:#101519eb;border:1px solid #ffffff14;border-radius:10px;padding:8px 10px;display:grid;gap:3px}
.scEd .layers label{display:flex;gap:7px;align-items:center;cursor:pointer}
.scEd .hint{position:absolute;left:58px;bottom:8px;right:10px;color:#c8d3da;font-size:12px;pointer-events:none;text-shadow:0 1px 2px #000}
.scEd .hud{position:absolute;left:58px;top:10px;background:#101519e6;border:1px solid #ffffff14;border-radius:8px;padding:5px 10px;font-size:12px;color:#c8d3da;max-width:62%}
.scEd .hud b{color:#62f1d0}
.scEd .bottom{grid-column:1/4;background:#101519;border-top:1px solid #ffffff12;display:grid;grid-template-columns:244px 1fr 300px;min-height:0}
.scEd .bottom .tl{position:relative;min-width:0;min-height:0}
.scEd .bottom canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.scEd .bottom .ctl{padding:8px;display:flex;flex-direction:column;gap:6px;border-right:1px solid #ffffff12;overflow:auto}
.scEd .bottom .res{padding:8px;border-left:1px solid #ffffff12;overflow:auto;font-size:12px}
.scEd .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.scEd .row>*{flex:0 0 auto}.scEd .row>.grow{flex:1 1 60px}
.scEd label.f{display:grid;grid-template-columns:96px 1fr;gap:6px;align-items:center;color:#c8d3da}
.scEd label.f.w{grid-template-columns:1fr}
.scEd .list{display:flex;flex-direction:column;gap:2px}
.scEd .item{display:flex;align-items:center;gap:7px;padding:5px 8px;border-radius:7px;cursor:pointer;color:#dfe7ec;min-height:30px}
.scEd .item:hover{background:#ffffff0f}.scEd .item.sel{background:#62f1d024;color:#62f1d0}
.scEd .item small{color:#8fa0ab;margin-left:auto}
.scEd .dot{width:10px;height:10px;border-radius:3px;flex:0 0 10px}
.scEd .card{background:#161d23;border:1px solid #ffffff12;border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:6px}
.scEd .left .card input:not([type=checkbox]){width:86px}
.scEd .msg{padding:6px 8px;border-radius:7px;background:#ffffff0c;font-size:12px;white-space:pre-wrap}
.scEd .msg.bad{background:#ff6a6a22;color:#ffb3b3}.scEd .msg.ok{background:#62f1d01c;color:#9ff5e1}
.scEd textarea.src{flex:1;font:12px/1.35 Consolas,'Cascadia Mono',monospace;resize:none;white-space:pre;tab-size:2;min-height:0}
.scEd .srcWrap{position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;padding:10px;background:#0a0e11}
.scEd .tabs button{border-radius:0;background:none;border-bottom:2px solid transparent;min-height:46px;padding:0 12px}
.scEd .tabs button.on{border-color:#62f1d0;background:none}
.scEd .pass{color:#62f1d0}.scEd .fail{color:#ff8d8d}
.scEd .chip{padding:1px 7px;border-radius:99px;background:#ffffff14;font-size:11px}
.scEd .chip.green{background:#2fbf6a;color:#04200e}.scEd .chip.yellow{background:#e6d44a;color:#241f00}.scEd .chip.orange{background:#f19a3a;color:#2a1300}.scEd .chip.brown{background:#a86c3f;color:#fff}.scEd .chip.red{background:#e0524f;color:#fff}
.scEd details summary{cursor:pointer;color:#c8d3da;padding:3px 0}
.scEd .gridsel{display:grid;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:3px;max-height:150px;overflow:auto}
.scEd .gridsel button{min-height:26px;padding:2px 4px;font-size:11px}
.scEd ::-webkit-scrollbar{width:8px;height:8px}.scEd ::-webkit-scrollbar-thumb{background:#ffffff26;border-radius:4px}
@media (max-width:1100px){.scEd{grid-template-columns:200px 1fr 250px}.scEd .bottom{grid-template-columns:200px 1fr 250px}}
@media (max-height:700px){.scEd{grid-template-rows:44px 1fr 124px}}
`
