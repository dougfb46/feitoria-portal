// Publicado como módulo estático. A consulta autenticada só acontece no toque do dono.
const PUB='ba705d74-ae0a-40ef-9150-f183bfdc6aee'
const VALIDADE=120000
const faixasPermitidas=new Set([
 'v1','v2','v3','v4','v5','v6','v7','v8','v9','v10','muitas','coletivas','coletiva',
 'vencidas','entregas','bloqueadas','p1','p2','p3','varios','semhora','normal','livre'
])
const iso=/^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/

function conferir(d){
 if(d?.situacao!=='respondida'||typeof d.resposta!=='string'||!d.resposta.trim()||
    !Array.isArray(d.faixas)||d.faixas.length<1||d.faixas.length>3||
    new Set(d.faixas).size!==d.faixas.length||!d.faixas.every(k=>faixasPermitidas.has(k))||
    typeof d.conferido_em!=='string'||!iso.test(d.conferido_em))return null
 const instante=Date.parse(d.conferido_em),idade=Date.now()-instante
 if(!Number.isFinite(instante)||idade< -5000||idade>=VALIDADE)return null
 const dia=d.conferido_em.slice(0,10)
 if(new Date(dia+'T12:00:00Z').toISOString().slice(0,10)!==dia)return null
 return instante
}

async function trecho(chave,signal){
 const url=new URL('./malta-voz-v1/'+chave+'.mp3',import.meta.url)
 const res=await fetch(url,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
 if(!res.ok)throw Error()
 const bytes=new Uint8Array(await res.arrayBuffer())
 // Somente trechos MP3 pré-cortados do site, sem ID3.
 if(bytes.length<4||bytes[0]!==255||(bytes[1]&224)!==224)throw Error()
 return bytes
}

function escrever(el,texto){
 el.replaceChildren()
 for(const parte of texto.split(/(\*[^*\n]+\*|_[^_\n]+_)/g)){
  if(parte.length>2&&(parte[0]==='*'||parte[0]==='_')&&parte.at(-1)===parte[0]){
   const detalhe=document.createElement(parte[0]==='*'?'strong':'em')
   detalhe.textContent=parte.slice(1,-1)
   el.append(detalhe)
  }else el.append(parte)
 }
}

export function montarVozTurno({grid,host,voz,call}){
 const permitido=()=>voz?.unidade===PUB&&!voz.sessao.aborted&&voz.autorizado()&&!host.hidden&&host.isConnected&&
  new URLSearchParams(location.search).get('restaurant_id')===PUB
 if(!permitido())return
 const card=document.createElement('article')
 card.className='mc-voz'
 card.innerHTML=`<div class="mc-linha mc-titulo">
   <div><h3>Tarefas de hoje</h3><small>Resumo do Malta em texto e áudio</small></div>
   <button type="button" aria-controls="mc-voz-resumo">Consultar agora</button>
  </div>
  <div id="mc-voz-resumo">
   <p role="status" aria-live="polite"></p>
   <div class="mc-voz-audio"></div>
   <div class="mc-voz-texto"></div>
  </div>`
 grid.prepend(card)
 const botao=card.querySelector('button'),aviso=card.querySelector('p')
 const texto=card.querySelector('.mc-voz-texto'),player=card.querySelector('.mc-voz-audio')
 let versao=0,limite,expiracao,controle,url,audio
 const ativo=()=>card.isConnected&&permitido()&&!document.hidden
 function soltarAudio(){
  if(audio){
   audio.onerror=audio.onplay=audio.ontimeupdate=null
   audio.pause();audio.removeAttribute('src');audio.load()
   player.replaceChildren();audio=null
  }
  if(url){URL.revokeObjectURL(url);url=null}
 }
 function limpar(mensagem=''){
  versao++
  clearTimeout(limite);clearTimeout(expiracao)
  controle?.abort();controle=null
  soltarAudio()
  texto.replaceChildren()
  aviso.textContent=mensagem
  botao.disabled=false;botao.textContent='Consultar agora'
 }
 function ocultar(){limpar()}
 function conferirTela(){if(!ativo())ocultar()}
 function desmontar(){
  limpar()
  botao.onclick=null
  document.removeEventListener('visibilitychange',conferirTela)
  window.removeEventListener('pagehide',ocultar)
  window.removeEventListener('popstate',conferirTela)
  voz.sessao.removeEventListener('abort',desmontar)
  card.remove()
 }
 document.addEventListener('visibilitychange',conferirTela)
 window.addEventListener('pagehide',ocultar)
 window.addEventListener('popstate',conferirTela)
 voz.sessao.addEventListener('abort',desmontar,{once:true})
 botao.onclick=async()=>{
  if(botao.disabled||!ativo())return
  limpar('Conferindo as tarefas…')
  const v=versao
  const vigente=()=>v===versao&&ativo()
  botao.disabled=true
  limite=setTimeout(()=>{if(v===versao)limpar('A consulta demorou. Tente novamente.')},25000)
  try{
   const d=await call('malta-gestao',{action:'voz_tarefas',requisicao:crypto.randomUUID()})
   if(!vigente())return
   const instante=conferir(d)
   if(instante===null){limpar('Não consegui confirmar as tarefas atuais. Consulte novamente.');return}
   const ate=instante+VALIDADE
   const expirar=()=>{if(v===versao)limpar('O resumo venceu. Consulte as tarefas novamente.')}
   expiracao=setTimeout(expirar,ate-Date.now())
   escrever(texto,d.resposta)
   aviso.textContent='Preparando o áudio…'
   const semAudio=()=>{
    if(!vigente())return
    soltarAudio()
    aviso.textContent='Áudio indisponível. Confira o resumo abaixo.'
   }
   controle=new AbortController()
   try{
    const partes=await Promise.all(d.faixas.map(k=>trecho(k,controle.signal)))
    if(!vigente())return
    if(Date.now()>=ate){expirar();return}
    url=URL.createObjectURL(new Blob(partes,{type:'audio/mpeg'}))
    audio=document.createElement('audio')
    audio.controls=true;audio.preload='metadata'
    audio.setAttribute('aria-label','Ouvir o resumo das tarefas do Malta')
    audio.onerror=semAudio
    audio.onplay=audio.ontimeupdate=()=>{
     if(v!==versao)return
     if(!ativo())ocultar()
     else if(Date.now()>=ate)expirar()
    }
    audio.src=url
    player.append(audio)
    aviso.textContent='Resumo pronto para ouvir.'
   }catch{semAudio()}
  }catch{
   if(vigente())limpar('Não consegui consultar as tarefas agora. Tente novamente.')
  }finally{
   if(v===versao){
    clearTimeout(limite)
    botao.disabled=false;botao.textContent='Atualizar resumo'
    if(!ativo())ocultar()
   }
  }
 }
 return desmontar
}
