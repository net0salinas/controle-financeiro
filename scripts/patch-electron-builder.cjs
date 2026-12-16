// Ajuste local do electron-builder para o Windows:
// - Ao gerar o instalador, o electron-builder executa o exe recém-criado com um
//   ambiente mínimo (só __COMPAT_LAYER). Em algumas máquinas o Windows recusa
//   com "spawn EPERM". Preservamos o ambiente do processo.
// - O antivírus também pode segurar o arquivo por alguns segundos; por isso há
//   uma espera/retry.
// O script é idempotente e roda antes de cada empacotamento.
const fs = require('fs');
const path = require('path');

const arquivo = path.join(
  __dirname,
  '..',
  'node_modules',
  'app-builder-lib',
  'out',
  'targets',
  'nsis',
  'NsisTarget.js'
);

const chamadaOriginal =
  'await wineVm.exec(installerPath, [], { env: { __COMPAT_LAYER: "RunAsInvoker" } });';
const chamadaCorrigida =
  'await wineVm.exec(installerPath, [], { env: { ...process.env, __COMPAT_LAYER: "RunAsInvoker" } });';
const marcador = '// valdas: espera o antivírus liberar o instalador';

if (!fs.existsSync(arquivo)) {
  console.warn('[valdas] electron-builder não encontrado; nada a ajustar.');
  process.exit(0);
}

let texto = fs.readFileSync(arquivo, 'utf8');

if (texto.includes(marcador)) {
  // Já tem o retry: garante o ambiente completo e o retry incondicional.
  texto = texto
    .split(chamadaOriginal)
    .join(chamadaCorrigida)
    .replace("if (erro.code !== 'EPERM' || tentativa >= 6) throw erro;", 'if (tentativa >= 150) throw erro;')
    .replace('if (tentativa >= 8) throw erro;', 'if (tentativa >= 150) throw erro;')
    .replace('if (tentativa >= 60) throw erro;', 'if (tentativa >= 150) throw erro;')
    .replace('setTimeout(resolve, 2000)', 'setTimeout(resolve, 3000)')
    .replace('setTimeout(resolve, 1500)', 'setTimeout(resolve, 3000)');
  fs.writeFileSync(arquivo, texto, 'utf8');
  console.log('[valdas] ajuste do electron-builder já aplicado.');
  process.exit(0);
}

if (!texto.includes(chamadaOriginal)) {
  console.warn('[valdas] padrão do electron-builder não encontrado; ajuste ignorado.');
  process.exit(0);
}

const bloco = `${marcador}
            for (let tentativa = 0; ; tentativa += 1) {
                try {
                    ${chamadaCorrigida}
                    break;
                }
                catch (erro) {
                    if (tentativa >= 150) throw erro;
                    await new Promise((resolve) => setTimeout(resolve, 3000));
                }
            }`;

texto = texto.replace(chamadaOriginal, bloco);
fs.writeFileSync(arquivo, texto, 'utf8');
console.log('[valdas] ajuste do electron-builder aplicado.');
