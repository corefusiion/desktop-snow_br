(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SnejinkaI18n = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_LANG = 'pt-BR';

  const STRINGS = {
    'pt-BR': {
      appTitle: 'Snejinka — Neve na Área de Trabalho',
      panelTitle: 'Snejinka',
      traySnowing: 'Snejinka — ativo na área de trabalho',
      trayPaused: 'Snejinka — pausado',
      trayBatteryPaused: 'Snejinka — pausado (economia de bateria)',
      traySettings: 'Configurações…',
      trayPause: 'Pausar',
      trayResume: 'Retomar',
      trayClear: 'Limpar tela',
      trayEvents: 'Eventos na tela',
      trayLanguage: 'Idioma',
      trayQuit: 'Sair',
      balloonTitle: 'Snejinka está ativo',
      balloonContent: 'A neve acumula nas janelas e reage ao movimento. Use Ctrl + mouse para rolar bolas de neve e clique no ícone da bandeja para configurar.',

      dragPanelTitle: 'Arraste aqui para mover o painel',
      langSwitchTitle: 'Alternar idioma (PT-BR / EN)',
      pauseTitle: 'Pausar (Ctrl+Alt+S)',
      resumeTitle: 'Retomar (Ctrl+Alt+S)',

      tabClimate: 'Clima',
      tabPhysics: 'Física',
      tabEvents: 'Eventos',
      tabAudio: 'Áudio',
      tabSystem: 'Sistema',

      seasonLabel: 'Estação',
      seasonNowPrefix: 'agora: ',
      hemisphereSouth: 'Sul',
      hemisphereNorth: 'Norte',
      hemisphereSouthTitle: 'Hemisfério Sul (estações do Brasil) — clique para alternar',
      hemisphereNorthTitle: 'Hemisfério Norte — clique para alternar',
      seasonAuto: 'Auto',
      seasonWinter: 'Inverno',
      seasonSpring: 'Primavera',
      seasonSummer: 'Verão',
      seasonAutumn: 'Outono',

      precipitationLabel: 'Precipitação',
      fallLight: 'Leve',
      fallSteady: 'Moderada',
      fallFlurry: 'Forte',

      sizeLabel: 'Tamanho',
      sizeAria: 'Tamanho das partículas',
      opacityLabel: 'Opacidade',
      opacityAria: 'Opacidade dos efeitos na tela',

      stormLabel: 'Tempestade',
      stormRain: 'Chuva',
      stormLightning: 'Raios',
      stormThunder: 'Trovões',

      toolLabel: 'Ferramenta de interação',
      toolGlove: 'Luva',
      toolGloveDesc: 'Varrer suave',
      toolShovel: 'Pá',
      toolShovelDesc: 'Limpar tudo',

      inertiaLabel: 'Inércia das janelas',
      inertiaHint: 'Sacuda ou arraste uma janela rapidamente para fazer a neve escorregar e cair.',
      inertiaAria: 'Sensibilidade da inércia ao mover janelas',
      inertiaOff: 'Desligada',
      inertiaNormal: 'Realista',
      inertiaStrong: 'Intensa',
      windowBendLabel: 'Inclinar guias pesadas',
      windowBendDesc: 'A borda da janela inclina e arqueia quando acumula muita neve',

      solarLabel: 'Ciclo solar',
      solarNowPrefix: 'agora: ',
      solarAuto: 'Auto',
      solarDawn: 'Amanh.',
      solarDay: 'Dia',
      solarSunset: 'Pôr Sol',
      solarNight: 'Noite',
      solarIntensityLabel: 'Filtro solar',
      solarIntensityAria: 'Intensidade do filtro atmosférico solar',

      diggerLabel: 'Retroescavadeira',
      diggerModeLabel: 'Ação da retroescavadeira',
      diggerModeEdge: 'Despejar na borda',
      diggerModeBall: 'Formar bolas',
      diggerSpawnBtn: '🚜 Chamar retroescavadeira',
      diggerHint: 'Arraste a retroescavadeira e solte em cima de qualquer janela.',
      treesLabel: 'Árvores nas janelas',

      birdsLabel: 'Pássaros em janelas e pastas',
      birdsDesc: 'Pousam em janelas e pastas do desktop, bicam a neve e voam ao susto',
      birdsCountLabel: 'Máx. pássaros',
      birdsCountAria: 'Quantidade máxima de pássaros na tela',

      audioSectionLabel: 'Som ambiente natural (Soundscapes)',
      audioMuteBtn: 'Som desativado',
      audioActiveBtn: 'Som ativado',
      audioRainLabel: 'Chuva / tempestade',
      audioWindLabel: 'Vento / brisa nas folhas',
      audioFireLabel: 'Lareira crepitando',
      audioBirdsLabel: 'Canto sutil de pássaros',
      audioHint: 'Sintetizado localmente via Web Audio API. Pausa com fade-out suave em tela cheia ou economia de bateria.',

      windLabel: 'Vento',
      windCalm: 'Calmo',
      windGusts: 'Rajadas',
      windGustsTitle: 'Ativar ou desativar rajadas naturais de vento',
      windResetTitle: 'Zerar vento',
      windAria: 'Direção e velocidade do vento',
      windDirs: ['L', 'SE', 'S', 'SO', 'O', 'NO', 'N', 'NE'],
      compassN: 'N',
      compassS: 'S',
      compassE: 'L',
      compassW: 'O',
      windForceLight: 'Fraco',
      windForceModerate: 'Moderado',
      windForceHeavy: 'Forte',
      windToward: '{force} · para {dir}',

      eventsAutoLabel: 'Eventos automáticos e manuais',
      eventTriggerBtn: 'Ativar',
      eventSanta: 'Trenó do Papai Noel',
      eventSantaDesc: 'Cruza o topo da tela com rastro brilhante',
      eventTrain: 'Trem de Inverno',
      eventTrainDesc: 'Percorre a barra de tarefas com fumaça',
      eventYeti: 'Yeti Curioso',
      eventYetiDesc: 'Visita bonecos de neve na sua área de trabalho',

      decorSectionLabel: 'Decoração interativa persistente',
      decorEnableLabel: 'Árvore de Natal / Sazonal',
      decorEnableDesc: 'Arraste na tela e clique para alternar enfeites e luzes.',
      decorStyleBtn: '🎨 Alternar enfeites',
      decorLightsBtn: '💡 Luzes',
      decorResetBtn: '↺ Centralizar',

      smartPauseLabel: 'Pausa inteligente e desempenho',
      pauseFullscreenLabel: 'Pausar em tela cheia',
      pauseFullscreenDesc: 'Suspende renderização em jogos, vídeos e apresentações',
      pauseBatteryLabel: 'Pausar em economia de bateria',
      pauseBatteryDesc: 'Suspende o loop quando o modo Economia do Windows estiver ativo',
      batteryActiveBadge: 'Economia de bateria ativa no Windows',

      clearBtn: 'Limpar tela',
      clearStatus: 'Neve limpa da tela',
      defaultStatus: 'Passe o cursor sobre a neve acumulada para varrer.',
      hintHtml: 'Arraste uma bola sobre outra e empilhe três para montar um boneco. <kbd>Ctrl</kbd> + mouse na neve para rolar.',

      autostartLabel: 'Iniciar com o Windows',
      quitBtn: 'Sair',

      statusSeasonWinter: 'Inverno — está nevando ❄',
      statusSeasonSpring: 'Primavera — pétalas caindo 🌸',
      statusSeasonSummer: 'Verão — borboletas no ar ☀',
      statusSeasonAutumn: 'Outono — folhas caindo 🍂',
      statusShovelCleared: 'A pá limpou esta borda',
      statusBallFlew: 'Puff! A bola de neve saiu voando',
      statusSnowmanBuilt: 'Você montou um boneco de neve! ⛄',
      statusAddSnowball: 'Adicione outra bola para fazer um boneco de neve',
      statusRollSnowball: 'Role pela neve para aumentar a bola',
      statusGatherPile: 'Juntando um monte',
      statusDiggerMadeSnowball: 'A escavadeira fez uma bola de neve. Arraste sobre outra.',
      statusDiggerMadePile: 'A escavadeira juntou um monte',
      statusDiggerPushing: 'A escavadeira está empurrando a bola de neve',
      statusDiggerSearching: 'A escavadeira foi procurar mais neve',
      statusDiggerDrop: 'Solte a escavadeira em outra janela',
      statusSanta: 'Ho ho ho! O trenó do Papai Noel cruzou o céu 🛷',
      statusTrain: 'Piuí! O trem de inverno partiu pela barra de tarefas 🚂',
      statusYeti: 'Um Yeti curioso apareceu para conferir o boneco de neve 👀',
      statusYetiNoSnowman: 'O Yeti passou por aqui procurando um boneco de neve!',
      statusDiggerDumpedEdge: 'A retroescavadeira despejou a neve pela borda',
      statusDiggerPlaced: 'Retroescavadeira posicionada em cima da guia',
      statusDiggerScooped: 'A retroescavadeira cavou neve da guia',
      statusDecorMoved: 'Posição da decoração salva automaticamente',
      statusDecorStyle: 'Enfeites e iluminação da decoração alternados ✨',
    },

    en: {
      appTitle: 'Snejinka — Desktop Snow',
      panelTitle: 'Snejinka',
      traySnowing: 'Snejinka — active on desktop',
      trayPaused: 'Snejinka — paused',
      trayBatteryPaused: 'Snejinka — paused (battery saver)',
      traySettings: 'Settings…',
      trayPause: 'Pause',
      trayResume: 'Resume',
      trayClear: 'Clear screen',
      trayEvents: 'Desktop events',
      trayLanguage: 'Language',
      trayQuit: 'Quit',
      balloonTitle: 'Snejinka is snowing',
      balloonContent: 'Snow settles on windows and reacts to movement. Hold Ctrl + pointer to roll a snowball or click the tray icon to configure.',

      dragPanelTitle: 'Drag here to move the panel',
      langSwitchTitle: 'Switch language (PT-BR / EN)',
      pauseTitle: 'Pause (Ctrl+Alt+S)',
      resumeTitle: 'Resume (Ctrl+Alt+S)',

      tabClimate: 'Weather',
      tabPhysics: 'Physics',
      tabEvents: 'Events',
      tabAudio: 'Audio',
      tabSystem: 'System',

      seasonLabel: 'Season',
      seasonNowPrefix: 'now: ',
      hemisphereSouth: 'South',
      hemisphereNorth: 'North',
      hemisphereSouthTitle: 'Southern Hemisphere seasons — click to switch',
      hemisphereNorthTitle: 'Northern Hemisphere seasons — click to switch',
      seasonAuto: 'Auto',
      seasonWinter: 'Winter',
      seasonSpring: 'Spring',
      seasonSummer: 'Summer',
      seasonAutumn: 'Autumn',

      precipitationLabel: 'Precipitation',
      fallLight: 'Light',
      fallSteady: 'Moderate',
      fallFlurry: 'Heavy',

      sizeLabel: 'Size',
      sizeAria: 'Size of falling particles',
      opacityLabel: 'Opacity',
      opacityAria: 'Overlay opacity',

      stormLabel: 'Storm',
      stormRain: 'Rain',
      stormLightning: 'Lightning',
      stormThunder: 'Thunder',

      toolLabel: 'Interaction tool',
      toolGlove: 'Glove',
      toolGloveDesc: 'Sweep gently',
      toolShovel: 'Shovel',
      toolShovelDesc: 'Clear it all',

      inertiaLabel: 'Window inertia',
      inertiaHint: 'Shake or drag a window fast to make settled snow slide and fall off.',
      inertiaAria: 'Window shake inertia sensitivity',
      inertiaOff: 'Off',
      inertiaNormal: 'Realistic',
      inertiaStrong: 'Strong',
      windowBendLabel: 'Tilt heavy window edges',
      windowBendDesc: 'Window top edge bows and tilts slightly under heavy snow weight',

      solarLabel: 'Solar cycle',
      solarNowPrefix: 'now: ',
      solarAuto: 'Auto',
      solarDawn: 'Dawn',
      solarDay: 'Day',
      solarSunset: 'Sunset',
      solarNight: 'Night',
      solarIntensityLabel: 'Solar tint',
      solarIntensityAria: 'Atmospheric solar filter intensity',

      diggerLabel: 'Backhoe excavator',
      diggerModeLabel: 'Excavator action',
      diggerModeEdge: 'Dump off edge',
      diggerModeBall: 'Make snowballs',
      diggerSpawnBtn: '🚜 Call excavator',
      diggerHint: 'Drag and drop the excavator onto any window top bar.',
      treesLabel: 'Window trees',

      birdsLabel: 'Window & folder birds',
      birdsDesc: 'Perch on windows and desktop folders, peck snow, and fly when startled',
      birdsCountLabel: 'Max birds',
      birdsCountAria: 'Maximum number of birds on screen',

      audioSectionLabel: 'Natural ambient soundscapes',
      audioMuteBtn: 'Audio muted',
      audioActiveBtn: 'Audio active',
      audioRainLabel: 'Rain / distant storm',
      audioWindLabel: 'Winter wind / leaf breeze',
      audioFireLabel: 'Crackling fireplace',
      audioBirdsLabel: 'Subtle birdsong',
      audioHint: 'Synthesized locally via Web Audio API. Fades out smoothly during fullscreen or battery saver.',

      windLabel: 'Wind',
      windCalm: 'Calm',
      windGusts: 'Gusts',
      windGustsTitle: 'Toggle natural wind gusts',
      windResetTitle: 'Reset wind',
      windAria: 'Wind direction and speed',
      windDirs: ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'],
      compassN: 'N',
      compassS: 'S',
      compassE: 'E',
      compassW: 'W',
      windForceLight: 'Light',
      windForceModerate: 'Moderate',
      windForceHeavy: 'Heavy',
      windToward: '{force} · toward {dir}',

      eventsAutoLabel: 'Automatic & manual events',
      eventTriggerBtn: 'Trigger',
      eventSanta: "Santa's Sleigh",
      eventSantaDesc: 'Glides across the top with a sparkling trail',
      eventTrain: 'Winter Train',
      eventTrainDesc: 'Rides across the taskbar puffing steam',
      eventYeti: 'Curious Yeti',
      eventYetiDesc: 'Visits snowmen built on your desktop',

      decorSectionLabel: 'Persistent interactive decoration',
      decorEnableLabel: 'Christmas / Seasonal Tree',
      decorEnableDesc: 'Drag anywhere on screen and click to toggle ornaments & lights.',
      decorStyleBtn: '🎨 Switch ornaments',
      decorLightsBtn: '💡 Lights',
      decorResetBtn: '↺ Center',

      smartPauseLabel: 'Smart pause & performance',
      pauseFullscreenLabel: 'Pause in fullscreen',
      pauseFullscreenDesc: 'Suspends rendering during games, videos, and presentations',
      pauseBatteryLabel: 'Pause on battery saver',
      pauseBatteryDesc: 'Suspends the loop when Windows Battery Saver is enabled',
      batteryActiveBadge: 'Windows Battery Saver is active',

      clearBtn: 'Clear screen',
      clearStatus: 'Snow cleared',
      defaultStatus: 'Move the pointer across a snowdrift to sweep it.',
      hintHtml: 'Drag a snowball onto another and stack three for a snowman. <kbd>Ctrl</kbd> + pointer in snow to roll.',

      autostartLabel: 'Start with Windows',
      quitBtn: 'Quit',

      statusSeasonWinter: 'Winter — snow is falling ❄',
      statusSeasonSpring: 'Spring — blossoms are falling 🌸',
      statusSeasonSummer: 'Summer — butterflies are out ☀',
      statusSeasonAutumn: 'Autumn — leaves are falling 🍂',
      statusShovelCleared: 'The shovel cleared this edge',
      statusBallFlew: 'Boom! The snowball flew off',
      statusSnowmanBuilt: 'You built a snowman! ⛄',
      statusAddSnowball: 'Add another snowball to build a snowman',
      statusRollSnowball: 'Roll through the snow to make the snowball bigger',
      statusGatherPile: 'Gathering a pile',
      statusDiggerMadeSnowball: 'The excavator made a snowball. Drag it onto another one.',
      statusDiggerMadePile: 'The excavator gathered a pile',
      statusDiggerPushing: 'The excavator is pushing the snowball',
      statusDiggerSearching: 'The excavator went to look for more',
      statusDiggerDrop: 'Drop the excavator onto another window',
      statusSanta: "Ho ho ho! Santa's sleigh flew across the sky 🛷",
      statusTrain: 'Choo-choo! The winter train departed along the taskbar 🚂',
      statusYeti: 'A curious Yeti came to check out your snowman 👀',
      statusYetiNoSnowman: 'The Yeti wandered by looking for a snowman!',
      statusDiggerDumpedEdge: 'The excavator dumped the snow off the edge',
      statusDiggerPlaced: 'Excavator placed on the window edge',
      statusDiggerScooped: 'The excavator scooped snow from the edge',
      statusDecorMoved: 'Decoration position saved automatically',
      statusDecorStyle: 'Decoration ornaments and lights updated ✨',
    },
  };

  function resolveLang(lang) {
    return lang && STRINGS[lang] ? lang : DEFAULT_LANG;
  }

  function getDict(lang) {
    return STRINGS[resolveLang(lang)];
  }

  function t(lang, key, vars) {
    const dict = getDict(lang);
    let val = dict[key] !== undefined ? dict[key] : STRINGS[DEFAULT_LANG][key];
    if (typeof val === 'string' && vars) {
      for (const k of Object.keys(vars)) {
        val = val.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      }
    }
    return val;
  }

  return { DEFAULT_LANG, STRINGS, resolveLang, getDict, t };
}));
