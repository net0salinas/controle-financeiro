// Processo principal do aplicativo desktop (Electron).
//
// - Serve o export estático do Next (pasta "out") pelo protocolo valdas://
//   (origem estável, então login e cache local continuam entre atualizações).
// - Fica na bandeja ao fechar a janela.
// - Verifica atualizações no GitHub Releases (electron-updater).
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  protocol,
  shell
} = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

const PASTA_APP = path.join(app.getAppPath(), 'out');
const ICONE = path.join(app.getAppPath(), 'public', 'icone.ico');
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

let janela = null;
let bandeja = null;
let saindo = false;
let avisouBandeja = false;
let verificando = false;
let checagemManual = false;

// Origem estável (localStorage/cache e sessão não se perdem a cada abertura).
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'valdas',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
]);

const instanciaUnica = app.requestSingleInstanceLock();
if (!instanciaUnica) {
  app.quit();
} else {
  app.on('second-instance', () => mostrarJanela());
  app.whenReady().then(iniciar);
}

function iniciar() {
  app.setAppUserModelId('br.com.valdas.controlefinanceiro');
  registrarProtocolo();
  criarJanela();
  criarBandeja();
  criarMenu();
  configurarAtualizacoes();
}

function registrarProtocolo() {
  protocol.handle('valdas', (requisicao) => {
    try {
      const { pathname } = new URL(requisicao.url);
      let rel = decodeURIComponent(pathname || '/');
      if (rel === '' || rel === '/') rel = '/index.html';

      const base = PASTA_APP.endsWith(path.sep) ? PASTA_APP : PASTA_APP + path.sep;
      const arquivo = path.normalize(path.join(PASTA_APP, rel));
      if (arquivo !== PASTA_APP && !arquivo.startsWith(base)) {
        return new Response('', { status: 403 });
      }

      const existe = fs.existsSync(arquivo) && fs.statSync(arquivo).isFile();
      if (!existe) {
        // Rotas sem extensão caem no index.html (aplicativo de página única).
        if (path.extname(rel) === '') {
          return servirArquivo(path.join(PASTA_APP, 'index.html'), rel);
        }
        return new Response('', { status: 404 });
      }
      return servirArquivo(arquivo, rel);
    } catch (erro) {
      console.error('Falha ao servir arquivo:', erro);
      return new Response('', { status: 500 });
    }
  });
}

function servirArquivo(arquivo, rel) {
  if (!fs.existsSync(arquivo)) return new Response('', { status: 404 });
  const conteudo = fs.readFileSync(arquivo);
  const tipo = TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream';
  const cache = rel.startsWith('/_next/static/')
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';
  return new Response(conteudo, {
    status: 200,
    headers: { 'Content-Type': tipo, 'Cache-Control': cache }
  });
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#f3f6fb',
    title: 'Valdas — Controle Financeiro',
    icon: ICONE,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  janela.once('ready-to-show', () => janela.show());
  janela.loadURL('valdas://app/index.html');

  janela.webContents.on('did-fail-load', (_evento, codigo, descricao) => {
    dialog.showErrorBox(
      'Valdas — Controle Financeiro',
      `Não foi possível abrir a interface (${codigo}: ${descricao}).\n\nSe o problema continuar, reinstale o aplicativo.`
    );
    saindo = true;
    app.quit();
  });

  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Fechar a janela mantém o aplicativo na bandeja.
  janela.on('close', (evento) => {
    if (saindo) return;
    evento.preventDefault();
    janela.hide();
    if (!avisouBandeja && bandeja) {
      avisouBandeja = true;
      try {
        bandeja.displayBalloon({
          title: 'Valdas — Controle Financeiro',
          content: 'O aplicativo continua rodando na bandeja. Clique no ícone para abrir.'
        });
      } catch {
        // alguns Windows não mostram o balão; sem problema
      }
    }
  });

  janela.on('closed', () => {
    janela = null;
  });
}

function mostrarJanela() {
  if (!janela) {
    criarJanela();
    return;
  }
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

function criarBandeja() {
  try {
    const icone = nativeImage.createFromPath(ICONE);
    bandeja = new Tray(icone);
    bandeja.setToolTip('Valdas — Controle Financeiro');
    bandeja.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Abrir o Valdas', click: mostrarJanela },
        { label: 'Verificar atualizações', click: () => void verificarAtualizacoes(true) },
        { type: 'separator' },
        {
          label: 'Sair',
          click: () => {
            saindo = true;
            app.quit();
          }
        }
      ])
    );
    bandeja.on('click', mostrarJanela);
    bandeja.on('double-click', mostrarJanela);
  } catch (erro) {
    console.error('Bandeja indisponível:', erro);
  }
}

function criarMenu() {
  const modelo = [
    {
      label: 'Arquivo',
      submenu: [
        { label: 'Recarregar', accelerator: 'CmdOrCtrl+R', click: () => janela?.reload() },
        { type: 'separator' },
        {
          label: 'Sair',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            saindo = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Editar',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'Visualizar',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Ajuda',
      submenu: [
        { label: 'Verificar atualizações', click: () => void verificarAtualizacoes(true) },
        { label: 'Sobre', click: mostrarSobre }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}

function caixa(opcoes) {
  if (janela && !janela.isDestroyed()) return dialog.showMessageBox(janela, opcoes);
  return dialog.showMessageBox(opcoes);
}

function mostrarSobre() {
  void caixa({
    type: 'info',
    title: 'Sobre',
    message: 'Valdas — Controle Financeiro',
    detail:
      `Versão ${app.getVersion()}\n\n` +
      'Controle financeiro pessoal da casa.\n' +
      'Os dados ficam no Supabase e uma cópia local permite usar sem internet.'
  });
}

function configurarAtualizacoes() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    verificando = false;
    checagemManual = false;
    void caixa({
      type: 'info',
      title: 'Atualização disponível',
      message: `Nova versão ${info.version} disponível.`,
      detail: 'Deseja baixar agora? A instalação é feita ao fechar o aplicativo.',
      buttons: ['Baixar agora', 'Depois'],
      defaultId: 0,
      cancelId: 1
    }).then((resposta) => {
      if (resposta.response === 0) {
        autoUpdater.downloadUpdate().catch((erro) => {
          void caixa({
            type: 'warning',
            title: 'Atualização',
            message: 'Não foi possível baixar a atualização.',
            detail: String(erro?.message || erro)
          });
        });
      }
    });
  });

  autoUpdater.on('update-not-available', () => {
    verificando = false;
    if (checagemManual) {
      checagemManual = false;
      void caixa({
        type: 'info',
        title: 'Atualizações',
        message: 'Você já está na versão mais recente.',
        detail: `Versão instalada: ${app.getVersion()}`
      });
    }
  });

  autoUpdater.on('download-progress', (progresso) => {
    if (janela && !janela.isDestroyed()) {
      janela.setTitle(`Baixando atualização… ${Math.round(progresso.percent)}%`);
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    if (janela && !janela.isDestroyed()) janela.setTitle('Valdas — Controle Financeiro');
    void caixa({
      type: 'info',
      title: 'Atualização pronta',
      message: `A versão ${info.version} foi baixada.`,
      detail:
        'Reiniciar agora para instalar? Se escolher "Depois", ela será instalada quando o aplicativo fechar.',
      buttons: ['Reiniciar agora', 'Depois'],
      defaultId: 0,
      cancelId: 1
    }).then((resposta) => {
      if (resposta.response === 0) {
        saindo = true;
        autoUpdater.quitAndInstall();
      }
    });
  });

  autoUpdater.on('error', (erro) => {
    verificando = false;
    if (janela && !janela.isDestroyed()) janela.setTitle('Valdas — Controle Financeiro');
    if (checagemManual) {
      checagemManual = false;
      void caixa({
        type: 'warning',
        title: 'Atualizações',
        message: 'Não foi possível verificar atualizações.',
        detail: String(erro?.message || erro)
      });
    }
  });

  // Verifica 12 s depois de abrir e a cada 4 horas.
  setTimeout(() => void verificarAtualizacoes(false), 12000);
  setInterval(() => void verificarAtualizacoes(false), 4 * 60 * 60 * 1000);
}

async function verificarAtualizacoes(manual) {
  if (!app.isPackaged) {
    if (manual) {
      void caixa({
        type: 'info',
        title: 'Atualizações',
        message: 'Disponível apenas no aplicativo instalado.',
        detail: 'No modo de desenvolvimento o aplicativo roda direto da pasta do projeto.'
      });
    }
    return;
  }
  if (verificando) return;
  verificando = true;
  checagemManual = manual;
  try {
    await autoUpdater.checkForUpdates();
  } catch (erro) {
    verificando = false;
    if (manual) {
      checagemManual = false;
      void caixa({
        type: 'warning',
        title: 'Atualizações',
        message: 'Não foi possível verificar atualizações.',
        detail: String(erro?.message || erro)
      });
    }
  }
}

ipcMain.handle('valdas:versao', () => app.getVersion());
ipcMain.handle('valdas:buscar-atualizacao', async () => {
  await verificarAtualizacoes(true);
  return true;
});

app.on('before-quit', () => {
  saindo = true;
});

app.on('window-all-closed', () => {
  // Com bandeja, o aplicativo continua rodando até "Sair".
  if (process.platform !== 'darwin' && saindo) app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  else mostrarJanela();
});
