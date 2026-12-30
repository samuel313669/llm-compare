(() => {
  "use strict";

  const FALLBACK_DATA = {"meta":{"benchmark":"Artificial Analysis Intelligence Index v5.1.1","version":"v5.1.1","sourceUrl":"https://artificialanalysis.ai/?intelligence-efficiency=time-per-task","extractedAt":"2026-12-28T05:11:49.630415Z","latestReleaseDate":"2026-12-21","evaluationCount":9},"creators":[{"slug":"alibaba","name":"Alibaba","color":"#ff7018","country":"cn"},{"slug":"aws","name":"Amazon","color":"#FF9900","country":"us"},{"slug":"anthropic","name":"Anthropic","color":"#cc785c","country":"us"},{"slug":"deepseek","name":"DeepSeek","color":"#2243e6","country":"cn"},{"slug":"google","name":"Google","color":"#34A853","country":"us"},{"slug":"ifm","name":"Institute of Foundation Models","color":"#1521a9","country":"ae"},{"slug":"kimi","name":"Kimi","color":"#047AFE","country":"cn"},{"slug":"meta","name":"Meta","color":"#0089f4","country":"us"},{"slug":"minimax","name":"MiniMax","color":"#EB3568","country":"cn"},{"slug":"mistral","name":"Mistral","color":"#f32e02","country":"fr"},{"slug":"nvidia","name":"NVIDIA","color":"#76b900","country":"us"},{"slug":"openai","name":"OpenAI","color":"#1f1f1f","country":"us"},{"slug":"reflection","name":"Reflection","color":"#195428","country":"us"},{"slug":"xai","name":"SpaceXAI","color":"#736cd3","country":"us"},{"slug":"tencent","name":"Tencent","color":"#5CB9FF","country":"cn"},{"slug":"thinking-machines","name":"Thinking Machines","color":"#676767","country":"us"},{"slug":"upstage","name":"Upstage","color":"#7c59f5","country":"kr"},{"slug":"zai","name":"Z.ai","color":"#1c7ff8","country":"cn"}],"countries":[{"code":"ae","label":"UAE"},{"code":"cn","label":"China"},{"code":"fr","label":"France"},{"code":"kr","label":"South Korea"},{"code":"us","label":"United States"}],"models":[{"id":"a2357475-4e83-47bf-91a7-bf69f9c24c90","slug":"claude-opus-5-6","name":"Claude Opus 5.6 (Max, Default Fallback)","shortName":"Claude Opus 5.6 (max)","suffix":"Max, Default Fallback","releaseName":"Claude Opus 5.6","releaseDate":"2026-12-21","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Anthropic","creatorSlug":"anthropic","creatorColor":"#cc785c","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":65.23,"progressIndex":366.77,"timePerTaskSec":1649.71,"timePerTaskMin":27.495,"costPerTask":{"total":11.53568,"input":7.51809,"nonCacheInput":0.00038,"cacheRead":4.81497,"cacheWrite":2.70274,"output":4.01759,"reasoning":2.33005,"answer":1.68754},"costTotal":11.5357,"tokensPerTask":{"output":199718.4,"reasoning":115793.8,"answer":83924.7},"outputTokens":199718.4,"effectiveTokensPerSec":121.06,"reasoningTokenShare":0.5798,"scorePerDollar":5.65,"scorePerMinute":2.37,"evaluations":{"briefcaseElo":1756.9,"automationbenchPartialScore":0.9176,"terminalBench41":0.7374,"frontiercode20":0.5087,"omniscienceAccuracy":0.762,"omniscienceHallucinationRate":0.3095,"gdpPdfAllPass":0.42,"hleDiamond":0.759,"frontierphysics":0.3438,"terminalBenchScience":0.8,"deeprsiElo":1986.6386,"gdpval":1768.84},"capabilities":{"financeAndAccounting":70.46,"strategyAndOps":74.24,"legal":69.24,"healthcareAndMedical":69.94,"engineering":69.6,"economics":68.52},"rank":1},{"id":"593f2d23-247b-41c9-a679-cebd225f0a9a","slug":"claude-fable-5-2","name":"Claude Fable 5.2 (Max, Default Fallback)","shortName":"Claude Fable 5.2 (max)","suffix":"Max, Default Fallback","releaseName":"Claude Fable 5.2","releaseDate":"2026-11-09","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Anthropic","creatorSlug":"anthropic","creatorColor":"#cc785c","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":61.89,"progressIndex":366.4,"timePerTaskSec":3076.72,"timePerTaskMin":51.279,"costPerTask":{"total":32.67073,"input":19.38241,"nonCacheInput":0.00074,"cacheRead":10.56099,"cacheWrite":8.82068,"output":13.28831,"reasoning":8.92038,"answer":4.36793},"costTotal":32.6707,"tokensPerTask":{"output":333702.0,"reasoning":224051.6,"answer":109650.4},"outputTokens":333702.0,"effectiveTokensPerSec":108.46,"reasoningTokenShare":0.6714,"scorePerDollar":1.89,"scorePerMinute":1.21,"evaluations":{"briefcaseElo":1777.53,"automationbenchPartialScore":0.8131,"terminalBench41":0.6212,"frontiercode20":0.4876,"omniscienceAccuracy":0.7913,"omniscienceHallucinationRate":0.5927,"gdpPdfAllPass":0.436,"hleDiamond":0.802,"frontierphysics":0.3291,"terminalBenchScience":0.7476,"deeprsiElo":1690.3216,"gdpval":1832.99},"capabilities":{"financeAndAccounting":65.48,"strategyAndOps":70.96,"legal":65.4,"healthcareAndMedical":65.9,"engineering":68.61,"economics":69.43},"rank":2},{"id":"1bb40beb-8574-4b7a-94ed-501ebca201d2","slug":"gpt-6-3-astra","name":"GPT-6.3 Astra (Max)","shortName":"GPT-6.3 Astra (max)","suffix":"Max","releaseName":"GPT-6.3 Astra","releaseDate":"2026-12-11","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"OpenAI","creatorSlug":"openai","creatorColor":"#1f1f1f","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":61.46,"progressIndex":368.91,"timePerTaskSec":960.84,"timePerTaskMin":16.014,"costPerTask":{"total":8.70513,"input":6.52187,"nonCacheInput":0.00067,"cacheRead":4.16157,"cacheWrite":2.35963,"output":2.18326,"reasoning":1.09844,"answer":1.08482},"costTotal":8.7051,"tokensPerTask":{"output":52585.5,"reasoning":26468.3,"answer":26117.2},"outputTokens":52585.5,"effectiveTokensPerSec":54.73,"reasoningTokenShare":0.5033,"scorePerDollar":7.06,"scorePerMinute":3.84,"evaluations":{"briefcaseElo":1747.92,"automationbenchPartialScore":0.8238,"terminalBench41":0.6616,"frontiercode20":0.4836,"omniscienceAccuracy":0.6537,"omniscienceHallucinationRate":0.64,"gdpPdfAllPass":0.476,"hleDiamond":0.739,"frontierphysics":0.3518,"terminalBenchScience":0.8286,"deeprsiElo":1793.9284,"gdpval":null},"capabilities":{"financeAndAccounting":62.88,"strategyAndOps":65.21,"legal":59.83,"healthcareAndMedical":58.08,"engineering":64.61,"economics":64.51},"rank":3},{"id":"7c667f2d-0149-4eb1-864c-7e66c166ad88","slug":"gemini-4-neon","name":"Gemini 4 Neon (Xhigh)","shortName":"Gemini 4 Neon (xhigh)","suffix":"Xhigh","releaseName":"Gemini 4 Neon","releaseDate":"2026-11-18","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Google","creatorSlug":"google","creatorColor":"#34A853","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":59.39,"progressIndex":358.92,"timePerTaskSec":1323.05,"timePerTaskMin":22.051,"costPerTask":{"total":10.80964,"input":8.43959,"nonCacheInput":0.04703,"cacheRead":1.84206,"cacheWrite":6.5505,"output":2.37004,"reasoning":1.21744,"answer":1.1526},"costTotal":10.8096,"tokensPerTask":{"output":158002.8,"reasoning":81162.5,"answer":76840.3},"outputTokens":158002.8,"effectiveTokensPerSec":119.42,"reasoningTokenShare":0.5137,"scorePerDollar":5.49,"scorePerMinute":2.69,"evaluations":{"briefcaseElo":1690.72,"automationbenchPartialScore":0.8925,"terminalBench41":0.6515,"frontiercode20":0.4441,"omniscienceAccuracy":0.6047,"omniscienceHallucinationRate":0.1442,"gdpPdfAllPass":0.41,"hleDiamond":0.713,"frontierphysics":0.2459,"terminalBenchScience":0.719,"deeprsiElo":1642.3453,"gdpval":null},"capabilities":{"financeAndAccounting":65.93,"strategyAndOps":68.47,"legal":65.65,"healthcareAndMedical":61.9,"engineering":63.55,"economics":63.88},"rank":4},{"id":"33fa44c1-6be4-4eb6-9543-bca3a6f6a132","slug":"claude-sonnet-5-6","name":"Claude Sonnet 5.6 (Max, Default Fallback)","shortName":"Claude Sonnet 5.6 (max)","suffix":"Max, Default Fallback","releaseName":"Claude Sonnet 5.6","releaseDate":"2026-12-21","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Anthropic","creatorSlug":"anthropic","creatorColor":"#cc785c","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":59.31,"progressIndex":358.47,"timePerTaskSec":1313.46,"timePerTaskMin":21.891,"costPerTask":{"total":7.96184,"input":5.72996,"nonCacheInput":0.00018,"cacheRead":3.72338,"cacheWrite":2.00641,"output":2.23188,"reasoning":1.39556,"answer":0.83632},"costTotal":7.9618,"tokensPerTask":{"output":223187.6,"reasoning":139555.8,"answer":83631.9},"outputTokens":223187.6,"effectiveTokensPerSec":169.92,"reasoningTokenShare":0.6253,"scorePerDollar":7.45,"scorePerMinute":2.71,"evaluations":{"briefcaseElo":1731.48,"automationbenchPartialScore":0.8343,"terminalBench41":0.6263,"frontiercode20":0.4885,"omniscienceAccuracy":0.716,"omniscienceHallucinationRate":0.3462,"gdpPdfAllPass":0.392,"hleDiamond":0.657,"frontierphysics":0.2699,"terminalBenchScience":0.7095,"deeprsiElo":null,"gdpval":1804.27},"capabilities":{"financeAndAccounting":66.53,"strategyAndOps":68.48,"legal":63.87,"healthcareAndMedical":63.43,"engineering":63.52,"economics":64.0},"rank":5},{"id":"909ed0ba-bcc5-4f38-8162-08a4e187a772","slug":"gemini-4-carbon","name":"Gemini 4 Carbon (High)","shortName":"Gemini 4 Carbon (high)","suffix":"High","releaseName":"Gemini 4 Carbon","releaseDate":"2026-10-28","isReasoning":true,"effortSlug":"high","effortLabel":"high","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Google","creatorSlug":"google","creatorColor":"#34A853","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":55.32,"progressIndex":353.38,"timePerTaskSec":1794.21,"timePerTaskMin":29.904,"costPerTask":{"total":8.74613,"input":6.07298,"nonCacheInput":0.02806,"cacheRead":2.35697,"cacheWrite":3.68795,"output":2.67316,"reasoning":1.44597,"answer":1.22719},"costTotal":8.7461,"tokensPerTask":{"output":133657.9,"reasoning":72298.4,"answer":61359.5},"outputTokens":133657.9,"effectiveTokensPerSec":74.49,"reasoningTokenShare":0.5409,"scorePerDollar":6.33,"scorePerMinute":1.85,"evaluations":{"briefcaseElo":1610.63,"automationbenchPartialScore":0.7751,"terminalBench41":0.6667,"frontiercode20":0.4056,"omniscienceAccuracy":0.5827,"omniscienceHallucinationRate":0.1142,"gdpPdfAllPass":0.412,"hleDiamond":0.691,"frontierphysics":0.1271,"terminalBenchScience":0.6571,"deeprsiElo":1648.6631,"gdpval":1732.68},"capabilities":{"financeAndAccounting":62.42,"strategyAndOps":62.09,"legal":62.6,"healthcareAndMedical":54.87,"engineering":59.89,"economics":61.53},"rank":6},{"id":"ea1d8234-bcd1-4106-98dd-e0cc5570011d","slug":"gemini-helium","name":"Gemini Helium (Xhigh)","shortName":"Gemini Helium (xhigh)","suffix":"Xhigh","releaseName":"Gemini Helium","releaseDate":"2026-12-18","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Google","creatorSlug":"google","creatorColor":"#34A853","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":55.31,"progressIndex":352.35,"timePerTaskSec":759.8,"timePerTaskMin":12.663,"costPerTask":{"total":3.7984,"input":2.55304,"nonCacheInput":0.04048,"cacheRead":1.15683,"cacheWrite":1.35572,"output":1.24536,"reasoning":0.61263,"answer":0.63273},"costTotal":3.7984,"tokensPerTask":{"output":166047.5,"reasoning":81683.9,"answer":84363.6},"outputTokens":166047.5,"effectiveTokensPerSec":218.54,"reasoningTokenShare":0.4919,"scorePerDollar":14.56,"scorePerMinute":4.37,"evaluations":{"briefcaseElo":1751.43,"automationbenchPartialScore":0.8519,"terminalBench41":0.6212,"frontiercode20":0.4016,"omniscienceAccuracy":0.5593,"omniscienceHallucinationRate":0.1808,"gdpPdfAllPass":0.374,"hleDiamond":0.647,"frontierphysics":0.2015,"terminalBenchScience":0.6238,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":64.16,"strategyAndOps":66.35,"legal":62.91,"healthcareAndMedical":59.4,"engineering":59.68,"economics":61.75},"rank":7},{"id":"a1a84b18-e8c9-48fb-8e04-6003bd9f6ff4","slug":"gpt-6-2-sol","name":"GPT-6.2 Sol (Max)","shortName":"GPT-6.2 Sol (max)","suffix":"Max","releaseName":"GPT-6.2 Sol","releaseDate":"2026-11-17","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"OpenAI","creatorSlug":"openai","creatorColor":"#1f1f1f","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":53.81,"progressIndex":354.61,"timePerTaskSec":563.17,"timePerTaskMin":9.386,"costPerTask":{"total":1.1421,"input":0.68831,"nonCacheInput":0.00017,"cacheRead":0.34597,"cacheWrite":0.34218,"output":0.45378,"reasoning":0.23519,"answer":0.21859},"costTotal":1.1421,"tokensPerTask":{"output":45378.2,"reasoning":23519.3,"answer":21858.9},"outputTokens":45378.2,"effectiveTokensPerSec":80.58,"reasoningTokenShare":0.5183,"scorePerDollar":47.11,"scorePerMinute":5.73,"evaluations":{"briefcaseElo":1606.6,"automationbenchPartialScore":0.6887,"terminalBench41":0.601,"frontiercode20":0.4438,"omniscienceAccuracy":0.6163,"omniscienceHallucinationRate":0.5543,"gdpPdfAllPass":0.448,"hleDiamond":0.64,"frontierphysics":0.2182,"terminalBenchScience":0.6762,"deeprsiElo":1570.4398,"gdpval":1551.76},"capabilities":{"financeAndAccounting":57.9,"strategyAndOps":58.95,"legal":56.28,"healthcareAndMedical":52.62,"engineering":57.1,"economics":59.57},"rank":8},{"id":"b0c462cf-f2d0-4126-9434-28db9502219f","slug":"gpt-6-1-terra","name":"GPT-6.1 Terra (Max)","shortName":"GPT-6.1 Terra (max)","suffix":"Max","releaseName":"GPT-6.1 Terra","releaseDate":"2026-10-26","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"OpenAI","creatorSlug":"openai","creatorColor":"#1f1f1f","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":47.06,"progressIndex":346.1,"timePerTaskSec":888.54,"timePerTaskMin":14.809,"costPerTask":{"total":1.07703,"input":0.74543,"nonCacheInput":8e-05,"cacheRead":0.48355,"cacheWrite":0.26179,"output":0.3316,"reasoning":0.20761,"answer":0.124},"costTotal":1.077,"tokensPerTask":{"output":66320.7,"reasoning":41521.4,"answer":24799.3},"outputTokens":66320.7,"effectiveTokensPerSec":74.64,"reasoningTokenShare":0.6261,"scorePerDollar":43.7,"scorePerMinute":3.18,"evaluations":{"briefcaseElo":1396.22,"automationbenchPartialScore":0.6396,"terminalBench41":0.5657,"frontiercode20":0.4208,"omniscienceAccuracy":0.4763,"omniscienceHallucinationRate":0.345,"gdpPdfAllPass":0.426,"hleDiamond":0.473,"frontierphysics":0.1505,"terminalBenchScience":0.581,"deeprsiElo":null,"gdpval":1480.53},"capabilities":{"financeAndAccounting":51.69,"strategyAndOps":50.03,"legal":47.77,"healthcareAndMedical":44.67,"engineering":49.55,"economics":50.6},"rank":9},{"id":"e994a6e0-d36b-4dab-8ae1-c1b469e4d9e2","slug":"muse-wonder-full","name":"Muse Wonder Full (Max)","shortName":"Muse Wonder Full (max)","suffix":"Max","releaseName":"Muse Wonder Full","releaseDate":"2026-10-12","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":null,"creatorName":"Meta","creatorSlug":"meta","creatorColor":"#0089f4","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":46.49,"progressIndex":341.68,"timePerTaskSec":null,"timePerTaskMin":null,"costPerTask":null,"costTotal":null,"tokensPerTask":{"output":101327.2,"reasoning":59091.0,"answer":42236.2},"outputTokens":101327.2,"effectiveTokensPerSec":null,"reasoningTokenShare":0.5832,"scorePerDollar":null,"scorePerMinute":null,"evaluations":{"briefcaseElo":1729.32,"automationbenchPartialScore":0.6683,"terminalBench41":0.5556,"frontiercode20":0.3776,"omniscienceAccuracy":0.4097,"omniscienceHallucinationRate":0.1756,"gdpPdfAllPass":0.5,"hleDiamond":0.485,"frontierphysics":0.1569,"terminalBenchScience":0.3714,"deeprsiElo":1448.9934,"gdpval":1857.09},"capabilities":{"financeAndAccounting":56.74,"strategyAndOps":55.98,"legal":51.79,"healthcareAndMedical":49.86,"engineering":51.08,"economics":56.73},"rank":10},{"id":"016154a8-f4e4-4ba2-a4ac-58f4ec7bfb8a","slug":"minimax-m4","name":"MiniMax-M4 (Max)","shortName":"MiniMax-M4 (max)","suffix":"Max","releaseName":"MiniMax-M4","releaseDate":"2026-12-03","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":2740,"sizeClass":"large","creatorName":"MiniMax","creatorSlug":"minimax","creatorColor":"#EB3568","country":"cn","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":43.39,"progressIndex":337.95,"timePerTaskSec":2299.08,"timePerTaskMin":38.318,"costPerTask":{"total":1.79818,"input":1.2344,"nonCacheInput":0.0001,"cacheRead":1.05979,"cacheWrite":0.17452,"output":0.56377,"reasoning":0.39086,"answer":0.17292},"costTotal":1.7982,"tokensPerTask":{"output":181862.6,"reasoning":126083.1,"answer":55779.5},"outputTokens":181862.6,"effectiveTokensPerSec":79.1,"reasoningTokenShare":0.6933,"scorePerDollar":24.13,"scorePerMinute":1.13,"evaluations":{"briefcaseElo":1623.23,"automationbenchPartialScore":0.7143,"terminalBench41":0.5859,"frontiercode20":0.3292,"omniscienceAccuracy":0.4097,"omniscienceHallucinationRate":0.4161,"gdpPdfAllPass":0.356,"hleDiamond":0.437,"frontierphysics":0.0463,"terminalBenchScience":0.4619,"deeprsiElo":1411.7563,"gdpval":null},"capabilities":{"financeAndAccounting":52.99,"strategyAndOps":56.09,"legal":46.37,"healthcareAndMedical":46.27,"engineering":46.73,"economics":51.2},"rank":11},{"id":"665c67ca-09eb-48f0-a7a3-0096e1d5de51","slug":"kimi-k3-1-pro","name":"Kimi K3.1 Pro (Max)","shortName":"Kimi K3.1 Pro (max)","suffix":"Max","releaseName":"Kimi K3.1 Pro","releaseDate":"2026-10-23","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":true,"openSourceCategorization":"commercial-license","parameters":2800,"sizeClass":"large","creatorName":"Kimi","creatorSlug":"kimi","creatorColor":"#047AFE","country":"cn","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":43.16,"progressIndex":336.82,"timePerTaskSec":2289.19,"timePerTaskMin":38.153,"costPerTask":{"total":4.55292,"input":3.75466,"nonCacheInput":0.00021,"cacheRead":2.69926,"cacheWrite":1.05519,"output":0.79826,"reasoning":0.44979,"answer":0.34847},"costTotal":4.5529,"tokensPerTask":{"output":79825.8,"reasoning":44979.2,"answer":34846.6},"outputTokens":79825.8,"effectiveTokensPerSec":34.87,"reasoningTokenShare":0.5635,"scorePerDollar":9.48,"scorePerMinute":1.13,"evaluations":{"briefcaseElo":1662.45,"automationbenchPartialScore":0.7316,"terminalBench41":0.6919,"frontiercode20":0.2545,"omniscienceAccuracy":0.4893,"omniscienceHallucinationRate":0.3734,"gdpPdfAllPass":0.506,"hleDiamond":0.373,"frontierphysics":0.05,"terminalBenchScience":0.3429,"deeprsiElo":1250.6636,"gdpval":1856.85},"capabilities":{"financeAndAccounting":54.31,"strategyAndOps":58.0,"legal":50.27,"healthcareAndMedical":48.97,"engineering":46.59,"economics":52.82},"rank":12},{"id":"ff2f3f3d-783f-4e27-8a39-47237501a313","slug":"muse-wonder","name":"Muse Wonder (Max)","shortName":"Muse Wonder (max)","suffix":"Max","releaseName":"Muse Wonder","releaseDate":"2026-10-12","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Meta","creatorSlug":"meta","creatorColor":"#0089f4","country":"us","modalities":{"image":true,"speech":true,"video":true},"intelligenceIndex":40.31,"progressIndex":335.22,"timePerTaskSec":468.31,"timePerTaskMin":7.805,"costPerTask":{"total":8.31857,"input":5.98493,"nonCacheInput":0.0003,"cacheRead":4.45875,"cacheWrite":1.52589,"output":2.33364,"reasoning":1.39054,"answer":0.9431},"costTotal":8.3186,"tokensPerTask":{"output":116681.9,"reasoning":69527.1,"answer":47154.8},"outputTokens":116681.9,"effectiveTokensPerSec":249.16,"reasoningTokenShare":0.5959,"scorePerDollar":4.85,"scorePerMinute":5.16,"evaluations":{"briefcaseElo":1658.65,"automationbenchPartialScore":0.5603,"terminalBench41":0.5354,"frontiercode20":0.2788,"omniscienceAccuracy":0.3803,"omniscienceHallucinationRate":0.2087,"gdpPdfAllPass":0.462,"hleDiamond":0.39,"frontierphysics":0.1029,"terminalBenchScience":0.2857,"deeprsiElo":null,"gdpval":1770.34},"capabilities":{"financeAndAccounting":51.46,"strategyAndOps":50.26,"legal":47.46,"healthcareAndMedical":45.81,"engineering":45.93,"economics":51.86},"rank":13},{"id":"80ecf181-9035-4955-b4b1-5fe885ebeb1d","slug":"deepseek-v4-1-flash","name":"DeepSeek V4.1 Flash 1214 (Max)","shortName":"DeepSeek V4.1 Flash 1214 (max)","suffix":"Max","releaseName":"DeepSeek V4.1 Flash 1214","releaseDate":"2026-12-14","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":552,"sizeClass":"large","creatorName":"DeepSeek","creatorSlug":"deepseek","creatorColor":"#2243e6","country":"cn","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":39.57,"progressIndex":332.87,"timePerTaskSec":1331.2,"timePerTaskMin":22.187,"costPerTask":{"total":1.1724,"input":0.8215,"nonCacheInput":2e-05,"cacheRead":0.32981,"cacheWrite":0.49167,"output":0.3509,"reasoning":0.24505,"answer":0.10586},"costTotal":1.1724,"tokensPerTask":{"output":292419.9,"reasoning":204204.4,"answer":88215.5},"outputTokens":292419.9,"effectiveTokensPerSec":219.67,"reasoningTokenShare":0.6983,"scorePerDollar":33.75,"scorePerMinute":1.78,"evaluations":{"briefcaseElo":1632.11,"automationbenchPartialScore":0.7577,"terminalBench41":0.5556,"frontiercode20":0.284,"omniscienceAccuracy":0.3877,"omniscienceHallucinationRate":0.6418,"gdpPdfAllPass":0.388,"hleDiamond":0.331,"frontierphysics":0.031,"terminalBenchScience":0.4143,"deeprsiElo":1272.1075,"gdpval":null},"capabilities":{"financeAndAccounting":46.53,"strategyAndOps":54.67,"legal":41.22,"healthcareAndMedical":43.09,"engineering":42.04,"economics":45.07},"rank":14},{"id":"fef6625d-9097-45f6-95c0-bcaa06e3d8e1","slug":"qwen4-max","name":"Qwen4 Max","shortName":"Qwen4 Max","suffix":null,"releaseName":"Qwen4 Max","releaseDate":"2026-11-16","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"Alibaba","creatorSlug":"alibaba","creatorColor":"#ff7018","country":"cn","modalities":{"image":true,"speech":false,"video":true},"intelligenceIndex":39.44,"progressIndex":333.94,"timePerTaskSec":1446.24,"timePerTaskMin":24.104,"costPerTask":{"total":2.38277,"input":1.84557,"nonCacheInput":0.00012,"cacheRead":1.30526,"cacheWrite":0.54018,"output":0.5372,"reasoning":0.34458,"answer":0.19262},"costTotal":2.3828,"tokensPerTask":{"output":119377.7,"reasoning":76573.1,"answer":42804.6},"outputTokens":119377.7,"effectiveTokensPerSec":82.54,"reasoningTokenShare":0.6414,"scorePerDollar":16.55,"scorePerMinute":1.64,"evaluations":{"briefcaseElo":1676.23,"automationbenchPartialScore":0.7363,"terminalBench41":0.4949,"frontiercode20":0.2645,"omniscienceAccuracy":0.437,"omniscienceHallucinationRate":0.2842,"gdpPdfAllPass":0.35,"hleDiamond":0.449,"frontierphysics":0.0254,"terminalBenchScience":0.2333,"deeprsiElo":null,"gdpval":1815.13},"capabilities":{"financeAndAccounting":54.69,"strategyAndOps":57.52,"legal":50.16,"healthcareAndMedical":47.35,"engineering":46.09,"economics":52.64},"rank":15},{"id":"77d3633a-0341-4326-965b-6dd3fc23cb55","slug":"muse-ember-1-1","name":"Muse Ember 1.1 (Max)","shortName":"Muse Ember 1.1 (max)","suffix":"Max","releaseName":"Muse Ember 1.1","releaseDate":"2026-12-08","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"small","creatorName":"Meta","creatorSlug":"meta","creatorColor":"#0089f4","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":37.37,"progressIndex":332.23,"timePerTaskSec":399.18,"timePerTaskMin":6.653,"costPerTask":{"total":0.09319,"input":0.05305,"nonCacheInput":1e-05,"cacheRead":0.03084,"cacheWrite":0.02221,"output":0.04014,"reasoning":0.02701,"answer":0.01313},"costTotal":0.0932,"tokensPerTask":{"output":114679.4,"reasoning":77174.3,"answer":37505.1},"outputTokens":114679.4,"effectiveTokensPerSec":287.29,"reasoningTokenShare":0.673,"scorePerDollar":400.97,"scorePerMinute":5.62,"evaluations":{"briefcaseElo":1568.42,"automationbenchPartialScore":0.6144,"terminalBench41":0.5404,"frontiercode20":0.2973,"omniscienceAccuracy":0.2497,"omniscienceHallucinationRate":0.2417,"gdpPdfAllPass":0.43,"hleDiamond":0.29,"frontierphysics":0.0704,"terminalBenchScience":0.2905,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":46.67,"strategyAndOps":48.86,"legal":40.41,"healthcareAndMedical":40.52,"engineering":41.78,"economics":45.94},"rank":16},{"id":"fb2872e1-cd16-4f4d-8ef1-fcd7682ec0b5","slug":"glm-5-4","name":"GLM-5.4 (Max)","shortName":"GLM-5.4 (max)","suffix":"Max","releaseName":"GLM-5.4","releaseDate":"2026-12-02","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":true,"openSourceCategorization":"commercial-license","parameters":754,"sizeClass":"large","creatorName":"Z.ai","creatorSlug":"zai","creatorColor":"#1c7ff8","country":"cn","modalities":{"image":true,"speech":false,"video":true},"intelligenceIndex":37.17,"progressIndex":328.82,"timePerTaskSec":848.09,"timePerTaskMin":14.135,"costPerTask":{"total":9.24924,"input":8.86689,"nonCacheInput":0.00011,"cacheRead":5.14266,"cacheWrite":3.72412,"output":0.38235,"reasoning":0.2149,"answer":0.16744},"costTotal":9.2492,"tokensPerTask":{"output":86896.9,"reasoning":48841.8,"answer":38055.1},"outputTokens":86896.9,"effectiveTokensPerSec":102.46,"reasoningTokenShare":0.5621,"scorePerDollar":4.02,"scorePerMinute":2.63,"evaluations":{"briefcaseElo":1652.44,"automationbenchPartialScore":0.5758,"terminalBench41":0.4646,"frontiercode20":0.2824,"omniscienceAccuracy":0.2603,"omniscienceHallucinationRate":0.1194,"gdpPdfAllPass":0.428,"hleDiamond":0.369,"frontierphysics":0.0221,"terminalBenchScience":0.2476,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":49.62,"strategyAndOps":50.21,"legal":45.02,"healthcareAndMedical":42.37,"engineering":43.5,"economics":50.36},"rank":17},{"id":"44cb7922-27b5-4333-b054-108e6178a519","slug":"mistral-5-0-flash","name":"Mistral 5 Flash (Max)","shortName":"Mistral 5 Flash (max)","suffix":"Max","releaseName":"Mistral 5 Flash","releaseDate":"2026-12-17","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":true,"openSourceCategorization":"commercial-license","parameters":422,"sizeClass":"large","creatorName":"Mistral","creatorSlug":"mistral","creatorColor":"#f32e02","country":"fr","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":36.74,"progressIndex":329.75,"timePerTaskSec":829.75,"timePerTaskMin":13.829,"costPerTask":{"total":0.96591,"input":0.88509,"nonCacheInput":2e-05,"cacheRead":0.6671,"cacheWrite":0.21798,"output":0.08082,"reasoning":0.05004,"answer":0.03077},"costTotal":0.9659,"tokensPerTask":{"output":134691.7,"reasoning":83400.5,"answer":51291.2},"outputTokens":134691.7,"effectiveTokensPerSec":162.33,"reasoningTokenShare":0.6192,"scorePerDollar":38.04,"scorePerMinute":2.66,"evaluations":{"briefcaseElo":1672.71,"automationbenchPartialScore":0.7927,"terminalBench41":0.4444,"frontiercode20":0.2488,"omniscienceAccuracy":0.3673,"omniscienceHallucinationRate":0.451,"gdpPdfAllPass":0.478,"hleDiamond":0.327,"frontierphysics":0.0206,"terminalBenchScience":0.2333,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":50.33,"strategyAndOps":57.49,"legal":45.66,"healthcareAndMedical":44.54,"engineering":40.34,"economics":48.57},"rank":18},{"id":"d17d37b6-218d-4933-a82e-02a44da5d142","slug":"amazon-ergo","name":"Amazon Ergo","shortName":"Amazon Ergo","suffix":null,"releaseName":"Amazon Ergo","releaseDate":"2026-12-01","isReasoning":true,"effortSlug":null,"effortLabel":null,"isOpenWeights":true,"openSourceCategorization":"commercial-license","parameters":1100,"sizeClass":"large","creatorName":"Amazon","creatorSlug":"aws","creatorColor":"#FF9900","country":"us","modalities":{"image":false,"speech":false,"video":false},"intelligenceIndex":35.07,"progressIndex":326.17,"timePerTaskSec":603.58,"timePerTaskMin":10.06,"costPerTask":{"total":2.15395,"input":1.56788,"nonCacheInput":5e-05,"cacheRead":0.87214,"cacheWrite":0.6957,"output":0.58606,"reasoning":0.37283,"answer":0.21323},"costTotal":2.1539,"tokensPerTask":{"output":195354.2,"reasoning":124278.1,"answer":71076.1},"outputTokens":195354.2,"effectiveTokensPerSec":323.66,"reasoningTokenShare":0.6362,"scorePerDollar":16.28,"scorePerMinute":3.49,"evaluations":{"briefcaseElo":1627.4,"automationbenchPartialScore":0.7008,"terminalBench41":0.5,"frontiercode20":0.2875,"omniscienceAccuracy":0.34,"omniscienceHallucinationRate":0.2263,"gdpPdfAllPass":0.246,"hleDiamond":0.205,"frontierphysics":0.0138,"terminalBenchScience":0.2048,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":47.11,"strategyAndOps":53.67,"legal":42.0,"healthcareAndMedical":43.42,"engineering":39.29,"economics":42.75},"rank":19},{"id":"59627802-1546-422c-9a65-65b61c022d36","slug":"grok-4-7","name":"Grok 4.7 (Xhigh)","shortName":"Grok 4.7 (xhigh)","suffix":"Xhigh","releaseName":"Grok 4.7","releaseDate":"2026-09-21","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"large","creatorName":"SpaceXAI","creatorSlug":"xai","creatorColor":"#736cd3","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":34.39,"progressIndex":320.55,"timePerTaskSec":1945.18,"timePerTaskMin":32.42,"costPerTask":{"total":16.0742,"input":15.08441,"nonCacheInput":0.0006,"cacheRead":9.73897,"cacheWrite":5.34484,"output":0.98979,"reasoning":0.59734,"answer":0.39245},"costTotal":16.0742,"tokensPerTask":{"output":126348.0,"reasoning":80806.8,"answer":45541.3},"outputTokens":126348.0,"effectiveTokensPerSec":64.95,"reasoningTokenShare":0.6396,"scorePerDollar":2.14,"scorePerMinute":1.06,"evaluations":{"briefcaseElo":1629.27,"automationbenchPartialScore":0.6867,"terminalBench41":0.2525,"frontiercode20":0.2888,"omniscienceAccuracy":0.427,"omniscienceHallucinationRate":0.2001,"gdpPdfAllPass":0.452,"hleDiamond":0.232,"frontierphysics":0.0574,"terminalBenchScience":0.1333,"deeprsiElo":null,"gdpval":1722.4},"capabilities":{"financeAndAccounting":52.61,"strategyAndOps":57.64,"legal":49.52,"healthcareAndMedical":46.02,"engineering":39.16,"economics":49.47},"rank":20},{"id":"7d064a11-6e78-4030-b535-cdf940615041","slug":"claude-haiku-5-5","name":"Claude Haiku 5.5 (Max)","shortName":"Claude Haiku 5.5 (max)","suffix":"Max","releaseName":"Claude Haiku 5.5","releaseDate":"2026-10-07","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"medium","creatorName":"Anthropic","creatorSlug":"anthropic","creatorColor":"#cc785c","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":34.15,"progressIndex":326.5,"timePerTaskSec":1108.06,"timePerTaskMin":18.468,"costPerTask":{"total":2.2751,"input":1.69152,"nonCacheInput":1e-05,"cacheRead":1.33576,"cacheWrite":0.35575,"output":0.58358,"reasoning":0.42401,"answer":0.15956},"costTotal":2.2751,"tokensPerTask":{"output":281270.4,"reasoning":212091.5,"answer":69179.0},"outputTokens":281270.4,"effectiveTokensPerSec":253.84,"reasoningTokenShare":0.754,"scorePerDollar":15.01,"scorePerMinute":1.85,"evaluations":{"briefcaseElo":1567.26,"automationbenchPartialScore":0.4587,"terminalBench41":0.3434,"frontiercode20":0.3493,"omniscienceAccuracy":0.3467,"omniscienceHallucinationRate":0.3423,"gdpPdfAllPass":0.358,"hleDiamond":0.296,"frontierphysics":0.0593,"terminalBenchScience":0.2,"deeprsiElo":null,"gdpval":1631.8},"capabilities":{"financeAndAccounting":45.16,"strategyAndOps":43.25,"legal":40.31,"healthcareAndMedical":37.94,"engineering":38.9,"economics":44.94},"rank":21},{"id":"d274918e-ea82-4951-8b37-8ed9ab898dbc","slug":"tencent-hy4","name":"Tencent Hy4","shortName":"Tencent Hy4","suffix":null,"releaseName":"Tencent Hy4","releaseDate":"2026-11-03","isReasoning":true,"effortSlug":"high","effortLabel":"high","isOpenWeights":true,"openSourceCategorization":"commercial-license","parameters":774,"sizeClass":"large","creatorName":"Tencent","creatorSlug":"tencent","creatorColor":"#5CB9FF","country":"cn","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":32.22,"progressIndex":325.9,"timePerTaskSec":944.05,"timePerTaskMin":15.734,"costPerTask":{"total":1.18835,"input":0.9741,"nonCacheInput":6e-05,"cacheRead":0.40284,"cacheWrite":0.57121,"output":0.21424,"reasoning":0.14292,"answer":0.07132},"costTotal":1.1883,"tokensPerTask":{"output":85663.5,"reasoning":57145.8,"answer":28517.7},"outputTokens":85663.5,"effectiveTokensPerSec":90.74,"reasoningTokenShare":0.6671,"scorePerDollar":27.11,"scorePerMinute":2.05,"evaluations":{"briefcaseElo":1440.9,"automationbenchPartialScore":0.6895,"terminalBench41":0.3788,"frontiercode20":0.3122,"omniscienceAccuracy":0.4997,"omniscienceHallucinationRate":0.8907,"gdpPdfAllPass":0.4,"hleDiamond":0.327,"frontierphysics":0.0458,"terminalBenchScience":0.1286,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":40.29,"strategyAndOps":49.58,"legal":36.71,"healthcareAndMedical":41.44,"engineering":37.66,"economics":41.11},"rank":22},{"id":"79f4d93a-79c0-45cb-a5b0-7435a23ed35a","slug":"muse-glimmer-1-5","name":"Muse Glimmer 1.5 (Xhigh)","shortName":"Muse Glimmer 1.5 (xhigh)","suffix":"Xhigh","releaseName":"Muse Glimmer 1.5","releaseDate":"2026-12-18","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":30,"sizeClass":"small","creatorName":"Meta","creatorSlug":"meta","creatorColor":"#0089f4","country":"us","modalities":{"image":true,"speech":false,"video":true},"intelligenceIndex":30.96,"progressIndex":323.42,"timePerTaskSec":404.8,"timePerTaskMin":6.747,"costPerTask":{"total":2.77119,"input":2.68173,"nonCacheInput":2e-05,"cacheRead":0.2553,"cacheWrite":2.42641,"output":0.08946,"reasoning":0.04735,"answer":0.0421},"costTotal":2.7712,"tokensPerTask":{"output":74547.0,"reasoning":39461.3,"answer":35085.6},"outputTokens":74547.0,"effectiveTokensPerSec":184.16,"reasoningTokenShare":0.5293,"scorePerDollar":11.17,"scorePerMinute":4.59,"evaluations":{"briefcaseElo":1543.39,"automationbenchPartialScore":0.5466,"terminalBench41":0.3485,"frontiercode20":0.2622,"omniscienceAccuracy":0.209,"omniscienceHallucinationRate":0.3392,"gdpPdfAllPass":0.444,"hleDiamond":0.247,"frontierphysics":0.0153,"terminalBenchScience":0.181,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":43.14,"strategyAndOps":45.73,"legal":37.78,"healthcareAndMedical":37.35,"engineering":35.96,"economics":43.51},"rank":23},{"id":"e2ed7885-d46b-4da7-a873-f12f88af0081","slug":"inkling-2-small","name":"Inkling 2 Small","shortName":"Inkling 2 Small","suffix":null,"releaseName":"Inkling 2 Small","releaseDate":"2026-11-05","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":594,"sizeClass":"large","creatorName":"Thinking Machines","creatorSlug":"thinking-machines","creatorColor":"#676767","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":27.88,"progressIndex":316.85,"timePerTaskSec":1625.05,"timePerTaskMin":27.084,"costPerTask":{"total":1.3906,"input":1.18806,"nonCacheInput":2e-05,"cacheRead":0.99023,"cacheWrite":0.19781,"output":0.20254,"reasoning":0.11731,"answer":0.08523},"costTotal":1.3906,"tokensPerTask":{"output":202539.6,"reasoning":117306.2,"answer":85233.4},"outputTokens":202539.6,"effectiveTokensPerSec":124.64,"reasoningTokenShare":0.5792,"scorePerDollar":20.05,"scorePerMinute":1.03,"evaluations":{"briefcaseElo":1526.86,"automationbenchPartialScore":0.4253,"terminalBench41":0.1414,"frontiercode20":0.2535,"omniscienceAccuracy":0.3377,"omniscienceHallucinationRate":0.2667,"gdpPdfAllPass":0.35,"hleDiamond":0.287,"frontierphysics":0.0246,"terminalBenchScience":0.0619,"deeprsiElo":null,"gdpval":1630.23},"capabilities":{"financeAndAccounting":45.06,"strategyAndOps":42.18,"legal":41.69,"healthcareAndMedical":38.15,"engineering":35.74,"economics":44.86},"rank":24},{"id":"6fb13851-40ce-4bda-ad3f-6b38e0c5daa7","slug":"gpt-6-luna","name":"GPT-6 Luna (Max)","shortName":"GPT-6 Luna (max)","suffix":"Max","releaseName":"GPT-6 Luna","releaseDate":"2026-09-22","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":null,"sizeClass":"medium","creatorName":"OpenAI","creatorSlug":"openai","creatorColor":"#1f1f1f","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":24.39,"progressIndex":316.43,"timePerTaskSec":669.81,"timePerTaskMin":11.163,"costPerTask":{"total":0.27399,"input":0.22614,"nonCacheInput":1e-05,"cacheRead":0.18684,"cacheWrite":0.03929,"output":0.04786,"reasoning":0.03557,"answer":0.01229},"costTotal":0.274,"tokensPerTask":{"output":89611.8,"reasoning":66828.3,"answer":22783.5},"outputTokens":89611.8,"effectiveTokensPerSec":133.79,"reasoningTokenShare":0.7458,"scorePerDollar":89.01,"scorePerMinute":2.18,"evaluations":{"briefcaseElo":1334.19,"automationbenchPartialScore":0.459,"terminalBench41":0.1263,"frontiercode20":0.2517,"omniscienceAccuracy":0.3963,"omniscienceHallucinationRate":0.7935,"gdpPdfAllPass":0.394,"hleDiamond":0.222,"frontierphysics":0.0315,"terminalBenchScience":0.0857,"deeprsiElo":null,"gdpval":1451.44},"capabilities":{"financeAndAccounting":34.98,"strategyAndOps":40.83,"legal":33.03,"healthcareAndMedical":32.29,"engineering":29.36,"economics":37.03},"rank":25},{"id":"ddfa876f-ec7d-4b90-8d60-24b6dde38328","slug":"qwen4-35b-a3b","name":"Qwen4 35B A3B (Xhigh)","shortName":"Qwen4 35B A3B (xhigh)","suffix":"Xhigh","releaseName":"Qwen4 35B A3B","releaseDate":"2026-12-04","isReasoning":true,"effortSlug":"xhigh","effortLabel":"xhigh","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":35,"sizeClass":"small","creatorName":"Alibaba","creatorSlug":"alibaba","creatorColor":"#ff7018","country":"cn","modalities":{"image":true,"speech":false,"video":true},"intelligenceIndex":23.97,"progressIndex":304.68,"timePerTaskSec":2983.89,"timePerTaskMin":49.731,"costPerTask":{"total":0.24059,"input":0.1404,"nonCacheInput":0.0,"cacheRead":0.09723,"cacheWrite":0.04317,"output":0.10019,"reasoning":0.07912,"answer":0.02108},"costTotal":0.2406,"tokensPerTask":{"output":278318.1,"reasoning":219764.5,"answer":58553.6},"outputTokens":278318.1,"effectiveTokensPerSec":93.27,"reasoningTokenShare":0.7896,"scorePerDollar":99.63,"scorePerMinute":0.48,"evaluations":{"briefcaseElo":1489.23,"automationbenchPartialScore":0.4911,"terminalBench41":0.2172,"frontiercode20":0.1606,"omniscienceAccuracy":0.1893,"omniscienceHallucinationRate":0.2044,"gdpPdfAllPass":0.314,"hleDiamond":0.111,"frontierphysics":0.0202,"terminalBenchScience":0.0524,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":39.63,"strategyAndOps":41.3,"legal":35.84,"healthcareAndMedical":31.78,"engineering":30.55,"economics":37.57},"rank":26},{"id":"c59f8f9b-343a-4baf-9ac9-1845f16232b7","slug":"solar-mini-4-5","name":"Solar Mini 4.5","shortName":"Solar Mini 4.5","suffix":null,"releaseName":"Solar Mini 4.5","releaseDate":"2026-12-08","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":false,"openSourceCategorization":"proprietary","parameters":34,"sizeClass":"small","creatorName":"Upstage","creatorSlug":"upstage","creatorColor":"#7c59f5","country":"kr","modalities":{"image":false,"speech":false,"video":false},"intelligenceIndex":22.76,"progressIndex":304.93,"timePerTaskSec":743.25,"timePerTaskMin":12.387,"costPerTask":{"total":1.09476,"input":1.00383,"nonCacheInput":0.0,"cacheRead":0.26491,"cacheWrite":0.73892,"output":0.09093,"reasoning":0.06241,"answer":0.02853},"costTotal":1.0948,"tokensPerTask":{"output":227334.3,"reasoning":156014.3,"answer":71320.0},"outputTokens":227334.3,"effectiveTokensPerSec":305.87,"reasoningTokenShare":0.6863,"scorePerDollar":20.79,"scorePerMinute":1.84,"evaluations":{"briefcaseElo":1319.75,"automationbenchPartialScore":0.6833,"terminalBench41":0.1212,"frontiercode20":0.1678,"omniscienceAccuracy":0.2087,"omniscienceHallucinationRate":0.2009,"gdpPdfAllPass":0.244,"hleDiamond":0.164,"frontierphysics":0.0,"terminalBenchScience":0.0333,"deeprsiElo":null,"gdpval":null},"capabilities":{"financeAndAccounting":40.55,"strategyAndOps":45.47,"legal":34.2,"healthcareAndMedical":34.53,"engineering":29.27,"economics":36.2},"rank":27},{"id":"69468cce-7b5c-414a-b498-41df4c34df85","slug":"reflection-beam","name":"Beam 1.0","shortName":"Beam 1.0","suffix":null,"releaseName":"Beam 1.0","releaseDate":"2026-10-16","isReasoning":true,"effortSlug":"max","effortLabel":"max","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":501,"sizeClass":"large","creatorName":"Reflection","creatorSlug":"reflection","creatorColor":"#195428","country":"us","modalities":{"image":false,"speech":false,"video":false},"intelligenceIndex":15.4,"progressIndex":295.58,"timePerTaskSec":108.18,"timePerTaskMin":1.803,"costPerTask":{"total":0.3851,"input":0.3431,"nonCacheInput":2e-05,"cacheRead":0.31345,"cacheWrite":0.02963,"output":0.042,"reasoning":0.025,"answer":0.017},"costTotal":0.3851,"tokensPerTask":{"output":38185.8,"reasoning":22731.1,"answer":15454.7},"outputTokens":38185.8,"effectiveTokensPerSec":352.98,"reasoningTokenShare":0.5953,"scorePerDollar":39.99,"scorePerMinute":8.54,"evaluations":{"briefcaseElo":976.2,"automationbenchPartialScore":0.435,"terminalBench41":0.0303,"frontiercode20":0.0508,"omniscienceAccuracy":0.3073,"omniscienceHallucinationRate":0.41,"gdpPdfAllPass":0.234,"hleDiamond":0.128,"frontierphysics":0.0044,"terminalBenchScience":0.0048,"deeprsiElo":null,"gdpval":1177.08},"capabilities":{"financeAndAccounting":30.49,"strategyAndOps":33.55,"legal":28.7,"healthcareAndMedical":28.82,"engineering":22.58,"economics":28.92},"rank":28},{"id":"e2c0623e-c855-4a61-bb66-be1f1ed43234","slug":"nemotron-3-5-super-vl","name":"Nemotron 3.5 Super VL","shortName":"Nemotron 3.5 Super VL","suffix":null,"releaseName":"Nemotron 3.5 Super VL","releaseDate":"2026-10-15","isReasoning":true,"effortSlug":"high","effortLabel":"high","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":120,"sizeClass":"medium","creatorName":"NVIDIA","creatorSlug":"nvidia","creatorColor":"#76b900","country":"us","modalities":{"image":true,"speech":false,"video":false},"intelligenceIndex":12.51,"progressIndex":282.58,"timePerTaskSec":318.86,"timePerTaskMin":5.314,"costPerTask":{"total":0.70252,"input":0.64522,"nonCacheInput":1e-05,"cacheRead":0.32174,"cacheWrite":0.32347,"output":0.0573,"reasoning":0.03867,"answer":0.01863},"costTotal":0.7025,"tokensPerTask":{"output":114602.5,"reasoning":77345.7,"answer":37256.8},"outputTokens":114602.5,"effectiveTokensPerSec":359.41,"reasoningTokenShare":0.6749,"scorePerDollar":17.81,"scorePerMinute":2.35,"evaluations":{"briefcaseElo":998.76,"automationbenchPartialScore":0.12,"terminalBench41":0.0,"frontiercode20":0.0611,"omniscienceAccuracy":0.2117,"omniscienceHallucinationRate":0.3049,"gdpPdfAllPass":0.156,"hleDiamond":0.088,"frontierphysics":0.0,"terminalBenchScience":0.0,"deeprsiElo":null,"gdpval":1162.41},"capabilities":{"financeAndAccounting":26.92,"strategyAndOps":21.29,"legal":25.68,"healthcareAndMedical":19.85,"engineering":22.11,"economics":27.25},"rank":29},{"id":"bb3d7e75-8e22-4082-b9d6-1db0803e042f","slug":"k2-horizon-375b-a23b","name":"K2 Horizon 375B A23B","shortName":"K2 Horizon 375B A23B","suffix":null,"releaseName":"K2 Horizon 375B A23B","releaseDate":"2026-09-03","isReasoning":true,"effortSlug":"high","effortLabel":"high","isOpenWeights":true,"openSourceCategorization":"permissive","parameters":375,"sizeClass":"large","creatorName":"Institute of Foundation Models","creatorSlug":"ifm","creatorColor":"#1521a9","country":"ae","modalities":{"image":false,"speech":false,"video":false},"intelligenceIndex":null,"progressIndex":291.07,"timePerTaskSec":null,"timePerTaskMin":null,"costPerTask":null,"costTotal":null,"tokensPerTask":null,"outputTokens":null,"effectiveTokensPerSec":null,"reasoningTokenShare":null,"scorePerDollar":null,"scorePerMinute":null,"evaluations":{"briefcaseElo":1288.49,"automationbenchPartialScore":0.2655,"terminalBench41":0.0152,"frontiercode20":0.1164,"omniscienceAccuracy":0.1863,"omniscienceHallucinationRate":0.2905,"gdpPdfAllPass":0.194,"hleDiamond":0.102,"frontierphysics":null,"terminalBenchScience":0.0,"deeprsiElo":null,"gdpval":1367.0},"capabilities":{"financeAndAccounting":32.09,"strategyAndOps":29.79,"legal":28.98,"healthcareAndMedical":26.17,"engineering":null,"economics":31.92},"rank":null}],"pareto":{"timePerTaskMin":["69468cce-7b5c-414a-b498-41df4c34df85","77d3633a-0341-4326-965b-6dd3fc23cb55","ff2f3f3d-783f-4e27-8a39-47237501a313","a1a84b18-e8c9-48fb-8e04-6003bd9f6ff4","ea1d8234-bcd1-4106-98dd-e0cc5570011d","1bb40beb-8574-4b7a-94ed-501ebca201d2","a2357475-4e83-47bf-91a7-bf69f9c24c90"],"costTotal":["77d3633a-0341-4326-965b-6dd3fc23cb55","b0c462cf-f2d0-4126-9434-28db9502219f","a1a84b18-e8c9-48fb-8e04-6003bd9f6ff4","ea1d8234-bcd1-4106-98dd-e0cc5570011d","33fa44c1-6be4-4eb6-9543-bca3a6f6a132","1bb40beb-8574-4b7a-94ed-501ebca201d2","a2357475-4e83-47bf-91a7-bf69f9c24c90"],"outputTokens":["69468cce-7b5c-414a-b498-41df4c34df85","a1a84b18-e8c9-48fb-8e04-6003bd9f6ff4","1bb40beb-8574-4b7a-94ed-501ebca201d2","a2357475-4e83-47bf-91a7-bf69f9c24c90"],"effectiveTokensPerSec":["a2357475-4e83-47bf-91a7-bf69f9c24c90","33fa44c1-6be4-4eb6-9543-bca3a6f6a132","ea1d8234-bcd1-4106-98dd-e0cc5570011d","ff2f3f3d-783f-4e27-8a39-47237501a313","77d3633a-0341-4326-965b-6dd3fc23cb55","d17d37b6-218d-4933-a82e-02a44da5d142","69468cce-7b5c-414a-b498-41df4c34df85","e2c0623e-c855-4a61-bb66-be1f1ed43234"]}};

  const SERIES_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4"];
  const COUNTRY_LABELS = { us: "US 美国", cn: "CN 中国", fr: "FR 法国", kr: "KR 韩国", ae: "AE 阿联酋" };

  const EVAL_COLUMNS = [
    { key: "briefcaseElo", label: "Briefcase Elo", fmt: v => v.toFixed(0), higher: true },
    { key: "automationbenchPartialScore", label: "AutomationBench", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "terminalBench41", label: "TB 4.1", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "frontiercode20", label: "FrontierCode 2.0", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "omniscienceAccuracy", label: "Omniscience", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "omniscienceHallucinationRate", label: "幻觉率↓", fmt: v => `${(v * 100).toFixed(1)}%`, higher: false },
    { key: "gdpPdfAllPass", label: "GDP.pdf", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "hleDiamond", label: "HLE-Diamond", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "frontierphysics", label: "FrontierPhysics", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true },
    { key: "terminalBenchScience", label: "TB-Science", fmt: v => `${(v * 100).toFixed(1)}%`, higher: true }
  ];

  const CAP_COLUMNS = [
    { key: "financeAndAccounting", label: "金融会计", fmt: v => v.toFixed(1), higher: true },
    { key: "strategyAndOps", label: "战略运营", fmt: v => v.toFixed(1), higher: true },
    { key: "legal", label: "法律", fmt: v => v.toFixed(1), higher: true },
    { key: "healthcareAndMedical", label: "医疗健康", fmt: v => v.toFixed(1), higher: true },
    { key: "engineering", label: "工程技术", fmt: v => v.toFixed(1), higher: true },
    { key: "economics", label: "经济学", fmt: v => v.toFixed(1), higher: true }
  ];

  const PRESET_SLUGS = {
    flagship: ["claude-opus-5-6", "claude-fable-5-2", "gpt-6-3-astra", "gemini-4-neon"],
    timeSweet: ["gpt-6-3-astra", "gemini-helium", "gpt-6-2-sol", "muse-ember-1-1"],
    openSource: ["kimi-k3-1-pro", "deepseek-v4-1-flash", "glm-5-4", "mistral-5-0-flash"],
    usCn: ["claude-opus-5-6", "gpt-6-3-astra", "minimax-m4", "kimi-k3-1-pro"]
  };

  let DATA = null;
  let MODEL_BY_ID = {};
  let PARETO = { timePerTaskMin: new Set(), costTotal: new Set(), outputTokens: new Set(), effectiveTokensPerSec: new Set() };

  const state = {
    activeTab: "panel-frontier",
    xMetric: "timePerTaskMin",
    scale: "log",
    bubble: "costTotal",
    license: "all", // all | prop | open | pareto
    showPareto: true,
    showLabels: true,
    enabledCountries: new Set(),
    hiddenCreators: new Set(),
    hoveredId: null,
    hoveredCreator: null,
    maxTimeMin: Infinity,
    maxCost: Infinity,
    bMode: "cost",
    bSort: "intel",
    mView: "evals",
    mSortKey: "intelligenceIndex",
    mSortDir: "desc",
    pinnedIds: [],
    tFilters: { open: false, prop: false, pareto: false }
  };

  const fmtCost = v => v == null ? "—" : v < 1 ? `$${v.toFixed(2)}` : `$${v.toFixed(2)}`;
  const fmtMin = v => v == null ? "—" : `${v.toFixed(1)}m`;
  const fmtTok = v => v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  const fmtTokFull = v => v == null ? "—" : Math.round(v).toLocaleString("en-US");
  const fmtTps = v => v == null ? "—" : `${v.toFixed(1)}`;
  const fmtRatio = v => v == null ? "—" : v >= 100 ? v.toFixed(0) : v.toFixed(1);

  function computeParetoIds(models, metricKey, maximizeX = false) {
    const eligible = models.filter(m => m.intelligenceIndex != null && m[metricKey] != null && m[metricKey] > 0);
    eligible.sort((a, b) => maximizeX ? (b[metricKey] - a[metricKey] || b.intelligenceIndex - a.intelligenceIndex) : (a[metricKey] - b[metricKey] || b.intelligenceIndex - a.intelligenceIndex));
    let maxY = -Infinity;
    const out = [];
    for (const m of eligible) {
      if (m.intelligenceIndex > maxY) {
        out.push(m.id);
        maxY = m.intelligenceIndex;
      }
    }
    if (maximizeX) out.reverse();
    return out;
  }

  function resolvePresetIds(presetKey) {
    const slugs = PRESET_SLUGS[presetKey] || [];
    const found = slugs.map(sl => DATA.models.find(m => m.slug === sl)?.id).filter(Boolean);
    return found.length >= 2 ? found : DATA.models.filter(m => m.intelligenceIndex != null).slice(0, 4).map(m => m.id);
  }

  function ingestData(raw, resetFilters = false) {
    DATA = raw;
    MODEL_BY_ID = Object.fromEntries(DATA.models.map(m => [m.id, m]));
    PARETO = {
      timePerTaskMin: new Set(computeParetoIds(DATA.models, "timePerTaskMin", false)),
      costTotal: new Set(computeParetoIds(DATA.models, "costTotal", false)),
      outputTokens: new Set(computeParetoIds(DATA.models, "outputTokens", false)),
      effectiveTokensPerSec: new Set(computeParetoIds(DATA.models, "effectiveTokensPerSec", true))
    };
    if (resetFilters || state.enabledCountries.size === 0) {
      state.enabledCountries = new Set(DATA.countries.map(c => c.code));
    }
    state.pinnedIds = state.pinnedIds.filter(id => Boolean(MODEL_BY_ID[id]));
    if (state.pinnedIds.length < 2) {
      state.pinnedIds = resolvePresetIds("timeSweet");
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toastBanner");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function applyTheme(mode) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = mode === "light" || mode === "dark" ? mode : "light dark";
    try {
      if (mode === "system") localStorage.removeItem("arena_color_scheme");
      else localStorage.setItem("arena_color_scheme", mode);
    } catch (_) {}
    document.querySelectorAll(".theme-btn").forEach(btn => btn.setAttribute("aria-pressed", btn.dataset.theme === mode ? "true" : "false"));
    requestAnimationFrame(drawChart);
  }

  function initTheme() {
    let saved = "system";
    try {
      const v = localStorage.getItem("arena_color_scheme");
      if (v === "light" || v === "dark") saved = v;
    } catch (_) {}
    document.querySelectorAll(".theme-btn").forEach(btn => {
      btn.setAttribute("aria-pressed", btn.dataset.theme === saved ? "true" : "false");
      btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
    });
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => requestAnimationFrame(drawChart));
    }
  }

  function updatePinnedBadge() {
    document.getElementById("pinnedCountBadge").textContent = String(state.pinnedIds.length);
  }

  function togglePin(id) {
    const m = MODEL_BY_ID[id];
    if (!m) return;
    const idx = state.pinnedIds.indexOf(id);
    if (idx !== -1) {
      if (state.pinnedIds.length <= 2) {
        showToast("对比栏至少保留 2 款模型");
        return;
      }
      state.pinnedIds.splice(idx, 1);
      showToast(`已移出对比: ${m.shortName}`);
    } else {
      if (state.pinnedIds.length >= 4) {
        const rem = MODEL_BY_ID[state.pinnedIds.shift()];
        showToast(`已替换 ${rem ? rem.shortName : ""} → ${m.shortName}`);
      } else {
        showToast(`已加入对比: ${m.shortName}`);
      }
      state.pinnedIds.push(id);
    }
    updatePinnedBadge();
    renderAdvisor();
    renderCompare();
    syncTablePinButtons();
    drawChart();
  }

  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv(rows, filename) {
    const header = [
      "Rank", "Model", "Creator", "Country", "License", "IntelligenceIndex",
      "TimePerTaskMin", "CostTotalUSD", "OutputTokens", "ReasoningTokens", "AnswerTokens",
      "EffectiveTokPerSec", "ScorePerMin", "ScorePerUSD", "ParetoTime", "ParetoCost"
    ];
    const lines = [header.join(",")];
    for (const m of rows) {
      lines.push([
        m.rank ?? "", `"${m.shortName}"`, `"${m.creatorName}"`, m.country.toUpperCase(),
        m.isOpenWeights ? "Open" : "Proprietary", m.intelligenceIndex ?? "",
        m.timePerTaskMin ?? "", m.costTotal ?? "", m.outputTokens ?? "",
        m.tokensPerTask?.reasoning ?? "", m.tokensPerTask?.answer ?? "",
        m.effectiveTokensPerSec ?? "", m.scorePerMinute ?? "", m.scorePerDollar ?? "",
        PARETO.timePerTaskMin.has(m.id) ? "true" : "false",
        PARETO.costTotal.has(m.id) ? "true" : "false"
      ].join(","));
    }
    triggerDownload(filename, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
    showToast(`已导出 ${rows.length} 款模型至 ${filename}`);
  }

  // Header & KPIs
  function renderHeaderAndKpis() {
    const bench = DATA.meta.benchmark || "Intelligence Index v5.1.1";
    document.getElementById("metaBenchmark").textContent = bench.replace("Artificial Analysis ", "");
    document.getElementById("metaSourceLine").textContent =
      `来源: artificialanalysis.ai · 最新模型: ${DATA.meta.latestReleaseDate || "未知"}`;

    const scored = DATA.models.filter(m => m.intelligenceIndex != null);
    const top1 = scored[0];
    const withTime = scored.filter(m => m.timePerTaskMin != null);
    const fastest = [...withTime].sort((a, b) => a.timePerTaskMin - b.timePerTaskMin)[0];
    const bestUnder10m = [...withTime].filter(m => m.timePerTaskMin <= 10).sort((a, b) => b.intelligenceIndex - a.intelligenceIndex)[0];
    const withCost = scored.filter(m => m.costTotal != null);
    const bestValue = [...withCost].sort((a, b) => b.scorePerDollar - a.scorePerDollar)[0];
    const bestOpen = scored.find(m => m.isOpenWeights);
    const openCount = DATA.models.filter(m => m.isOpenWeights).length;

    document.getElementById("kpiGrid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">智力指数冠军</div>
        <div class="kpi-main">
          <span class="kpi-val">${top1.intelligenceIndex.toFixed(1)}</span>
          <span class="kpi-side">${fmtMin(top1.timePerTaskMin)} · ${fmtCost(top1.costTotal)}</span>
        </div>
        <div class="kpi-title">${top1.shortName}</div>
        <div class="kpi-sub">领先第 2 名 +${(top1.intelligenceIndex - scored[1].intelligenceIndex).toFixed(1)} 分</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">10 分钟内最强甜点</div>
        <div class="kpi-main">
          <span class="kpi-val">${bestUnder10m.intelligenceIndex.toFixed(1)}</span>
          <span class="kpi-side">${fmtMin(bestUnder10m.timePerTaskMin)}</span>
        </div>
        <div class="kpi-title">${bestUnder10m.shortName}</div>
        <div class="kpi-sub">成本 ${fmtCost(bestUnder10m.costTotal)} · 最快: ${fastest.shortName} (${fmtMin(fastest.timePerTaskMin)})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">时间与成本帕累托前沿</div>
        <div class="kpi-main">
          <span class="kpi-val">${PARETO.timePerTaskMin.size} / ${PARETO.costTotal.size}</span>
          <span class="kpi-side kpi-side-muted">时间 / 成本</span>
        </div>
        <div class="kpi-title">最高分/$: ${bestValue.shortName}</div>
        <div class="kpi-sub">${fmtRatio(bestValue.scorePerDollar)} 分/$ (${fmtCost(bestValue.costTotal)})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">模型覆盖与开源领跑</div>
        <div class="kpi-main">
          <span class="kpi-val">${DATA.models.length}</span>
          <span class="kpi-side kpi-side-muted">${openCount} 开源 / ${DATA.models.length - openCount} 闭源</span>
        </div>
        <div class="kpi-title">开源第 1: ${bestOpen ? `${bestOpen.shortName} (${bestOpen.intelligenceIndex.toFixed(1)})` : "—"}</div>
        <div class="kpi-sub">${DATA.creators.length} 家厂商 · ${DATA.countries.length} 个国家/地区</div>
      </div>
    `;
  }

  // Tabs
  const tabs = [...document.querySelectorAll('#mainTablist [role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function activateTab(tab, focusTab = false) {
    const targetId = tab.dataset.panel;
    state.activeTab = targetId;
    for (const t of tabs) {
      const sel = t === tab;
      t.setAttribute("aria-selected", sel ? "true" : "false");
      t.tabIndex = sel ? 0 : -1;
    }
    for (const p of panels) {
      if (p.id === targetId) { p.hidden = false; p.tabIndex = 0; }
      else { p.hidden = "until-found"; p.removeAttribute("tabindex"); }
    }
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (focusTab) tab.focus();
    if (targetId === "panel-frontier") requestAnimationFrame(drawChart);
  }
  for (const tab of tabs) {
    tab.addEventListener("click", () => activateTab(tab, false));
    tab.addEventListener("keydown", e => {
      const idx = tabs.indexOf(tab);
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); activateTab(next, true); }
    });
  }
  for (const p of panels) {
    p.addEventListener("beforematch", () => {
      const matching = tabs.find(t => t.dataset.panel === p.id);
      if (matching) activateTab(matching, false);
    });
  }

  // Country Filter Bar
  function buildCountryFilters() {
    const bar = document.getElementById("countryFilterBar");
    bar.innerHTML = `<span class="meta-note">国家/地区:</span>`;
    for (const c of DATA.countries) {
      const count = DATA.models.filter(m => m.country === c.code).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-toggle ctry-chip";
      btn.dataset.country = c.code;
      btn.setAttribute("aria-pressed", state.enabledCountries.has(c.code) ? "true" : "false");
      btn.textContent = `${COUNTRY_LABELS[c.code] || c.code.toUpperCase()} (${count})`;
      btn.addEventListener("click", () => {
        if (state.enabledCountries.has(c.code)) {
          if (state.enabledCountries.size === 1) state.enabledCountries = new Set(DATA.countries.map(x => x.code));
          else state.enabledCountries.delete(c.code);
        } else {
          state.enabledCountries.add(c.code);
        }
        syncCountryButtons();
        drawChart();
        renderLegend();
      });
      bar.appendChild(btn);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "seg-btn";
    reset.style.color = "var(--primary)";
    reset.textContent = "重置";
    reset.addEventListener("click", () => {
      state.enabledCountries = new Set(DATA.countries.map(x => x.code));
      state.hiddenCreators.clear();
      syncCountryButtons();
      drawChart();
      renderLegend();
    });
    bar.appendChild(reset);
  }
  function syncCountryButtons() {
    document.querySelectorAll(".ctry-chip").forEach(btn => btn.setAttribute("aria-pressed", state.enabledCountries.has(btn.dataset.country) ? "true" : "false"));
  }

  function getChartModels() {
    const pSet = PARETO[state.xMetric];
    return DATA.models.filter(m => {
      if (m.intelligenceIndex == null || m[state.xMetric] == null || m[state.xMetric] <= 0) return false;
      if (!state.enabledCountries.has(m.country)) return false;
      if (state.hiddenCreators.has(m.creatorSlug)) return false;
      if (state.license === "prop" && m.isOpenWeights) return false;
      if (state.license === "open" && !m.isOpenWeights) return false;
      if (state.license === "pareto" && !pSet.has(m.id)) return false;
      return true;
    });
  }

  function renderAdvisor() {
    const eligible = DATA.models.filter(m => {
      if (m.intelligenceIndex == null) return false;
      if (Number.isFinite(state.maxTimeMin) && (m.timePerTaskMin == null || m.timePerTaskMin > state.maxTimeMin)) return false;
      if (Number.isFinite(state.maxCost) && (m.costTotal == null || m.costTotal > state.maxCost)) return false;
      return true;
    }).sort((a, b) => b.intelligenceIndex - a.intelligenceIndex);

    const conds = [];
    if (Number.isFinite(state.maxTimeMin)) conds.push(`耗时 ≤ ${state.maxTimeMin}m`);
    if (Number.isFinite(state.maxCost)) conds.push(`成本 ≤ $${state.maxCost}`);
    document.getElementById("advisorTitle").textContent = conds.length ? `满足 ${conds.join(" 且 ")} 的最优 Top 3` : "全场最高智力指数 Top 3（点击加入对比）";
    document.getElementById("advisorSub").textContent = `符合条件: ${eligible.length} / ${DATA.models.filter(m => m.intelligenceIndex != null).length} 款`;

    const grid = document.getElementById("advisorGrid");
    const top3 = eligible.slice(0, 3);
    if (!top3.length) {
      grid.innerHTML = `<div class="card meta-note" style="grid-column:1/-1;">当前时间 SLA 与成本预算组合下暂无达标模型，请适当放宽条件。</div>`;
      return;
    }
    grid.innerHTML = top3.map((m, i) => {
      const pinned = state.pinnedIds.includes(m.id);
      return `
        <button type="button" data-pin="${m.id}" class="advisor-card ${pinned ? "is-pinned" : ""}">
          <div class="row-between" style="flex-wrap:nowrap;">
            <div class="row-wrap" style="gap:6px; min-width:0; flex-wrap:nowrap;">
              <span class="rank-pill">#${i + 1}</span>
              <span class="dot" style="background:${safeCreatorColor(m.creatorColor)}"></span>
              <span class="fw-600 truncate" style="font-size:12px;">${m.shortName}</span>
            </div>
            <span class="${pinned ? "text-primary fw-600" : "text-muted"}" style="font-size:12px; white-space:nowrap;">${pinned ? "✓ 对比中" : "+ 对比"}</span>
          </div>
          <div class="row-between mono tabular">
            <span style="font-size:20px; font-weight:700;">${m.intelligenceIndex.toFixed(1)}</span>
            <span class="text-emerald fw-600" style="font-size:12px;">${fmtMin(m.timePerTaskMin)} · ${fmtCost(m.costTotal)}</span>
          </div>
          <div class="row-between text-muted tabular" style="font-size:12px;">
            <span>${fmtTok(m.outputTokens)} tok · ${fmtTps(m.effectiveTokensPerSec)} tok/s</span>
            <span>${PARETO.timePerTaskMin.has(m.id) ? '<span class="text-primary fw-600">◆ 时间前沿</span>' : m.isOpenWeights ? '<span class="text-emerald">开源</span>' : "闭源"}</span>
          </div>
        </button>
      `;
    }).join("");
    grid.querySelectorAll("[data-pin]").forEach(b => b.addEventListener("click", () => togglePin(b.dataset.pin)));
  }

  function safeCreatorColor(hex) {
    if (hex === "#1f1f1f") return "var(--text)";
    return hex || "#3b82f6";
  }

  // Canvas Chart
  const canvas = document.getElementById("aaCanvas");
  const chartContainer = document.getElementById("chartContainer");
  const tooltipEl = document.getElementById("chartTooltip");
  let plottedPoints = [];

  function readThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const get = (v, fb) => (cs.getPropertyValue(v) || "").trim() || fb;
    return {
      fg: get("--text", "#0f172a"),
      muted: get("--muted", "#475569"),
      border: get("--border", "rgba(148,163,184,0.28)"),
      panel: get("--panel", "#ffffff"),
      primary: get("--primary", "#2d4ce6"),
      emerald: get("--emerald", "#047857")
    };
  }

  function computeTicksLog(minVal, maxVal, key) {
    if (key === "timePerTaskMin") return [1, 2, 3, 5, 7, 10, 15, 20, 30, 45, 60].filter(v => v >= minVal * 0.9 && v <= maxVal * 1.1);
    if (key === "costTotal") return [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 40].filter(v => v >= minVal * 0.9 && v <= maxVal * 1.1);
    if (key === "effectiveTokensPerSec") return [30, 50, 75, 100, 150, 200, 300, 400].filter(v => v >= minVal * 0.9 && v <= maxVal * 1.1);
    return [20000, 30000, 50000, 75000, 100000, 150000, 200000, 300000, 400000].filter(v => v >= minVal * 0.9 && v <= maxVal * 1.1);
  }

  function computeTicksLinear(minVal, maxVal, count = 6) {
    const span = maxVal - minVal || 1;
    const rawStep = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step = mag;
    if (norm > 5) step = 10 * mag;
    else if (norm > 2) step = 5 * mag;
    else if (norm > 1) step = 2 * mag;
    const ticks = [];
    for (let v = Math.ceil(minVal / step) * step; v <= maxVal + step * 0.001; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return ticks;
  }

  function drawChart() {
    const rect = chartContainer.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = rect.width;
    const H = rect.height;
    const colors = readThemeColors();
    ctx.clearRect(0, 0, W, H);

    const isCompact = W < 520;
    const pad = { top: 22, right: isCompact ? 20 : 32, bottom: 48, left: isCompact ? 42 : 50 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const models = getChartModels();
    const xKey = state.xMetric;
    const isLog = state.scale === "log";
    const maximizeX = xKey === "effectiveTokensPerSec";
    const pSet = PARETO[xKey];

    if (!models.length) {
      ctx.fillStyle = colors.muted;
      ctx.font = "13px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("当前筛选条件下无匹配模型，请重置筛选。", W / 2, H / 2);
      plottedPoints = [];
      return;
    }

    const xs = models.map(m => m[xKey]);
    const ys = models.map(m => m.intelligenceIndex);
    let xMin = Math.min(...xs);
    let xMax = Math.max(...xs);
    if (isLog) { xMin *= 0.82; xMax *= 1.18; }
    else { xMin = maximizeX ? Math.max(0, xMin * 0.85) : 0; xMax *= 1.08; }
    const yMin = Math.max(0, Math.floor((Math.min(...ys) - 4) / 5) * 5);
    const yMax = Math.min(75, Math.ceil((Math.max(...ys) + 4) / 5) * 5);

    const mapX = v => isLog
      ? pad.left + ((Math.log10(v) - Math.log10(xMin)) / (Math.log10(xMax) - Math.log10(xMin))) * plotW
      : pad.left + ((v - xMin) / (xMax - xMin || 1)) * plotW;
    const mapY = v => pad.top + ((yMax - v) / (yMax - yMin || 1)) * plotH;

    // Grid
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const yt of computeTicksLinear(yMin, yMax, 6)) {
      const y = mapY(yt);
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.muted;
      ctx.fillText(`${yt}`, pad.left - 8, y);
    }

    const xTicks = isLog ? computeTicksLog(xMin, xMax, xKey) : computeTicksLinear(xMin, xMax, isCompact ? 4 : 6);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let lastX = -Infinity;
    for (const xt of xTicks) {
      const x = mapX(xt);
      if (x < pad.left - 2 || x > W - pad.right + 2 || x - lastX < 46) continue;
      lastX = x;
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, H - pad.bottom); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.muted;
      const lbl = xKey === "timePerTaskMin" ? `${xt}m` : xKey === "costTotal" ? `$${xt}` : xKey === "outputTokens" ? fmtTok(xt) : `${xt}`;
      ctx.fillText(lbl, x, H - pad.bottom + 8);
    }
    ctx.restore();

    // Axis title
    ctx.save();
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    const axisLabels = {
      timePerTaskMin: `单任务平均耗时 (${isLog ? "Log" : "Linear"}, 分钟 — 越左越快)`,
      costTotal: `单任务加权成本 (${isLog ? "Log" : "Linear"}, USD — 越左越便宜)`,
      outputTokens: `单任务输出 Tokens (${isLog ? "Log" : "Linear"} — 越左越精简)`,
      effectiveTokensPerSec: `端到端输出速度 (${isLog ? "Log" : "Linear"}, tok/s — 越右越快)`
    };
    ctx.fillText(axisLabels[xKey], pad.left + plotW / 2, H - 14);
    ctx.restore();

    // SLA Shade on Time/Cost axis
    const slaVal = xKey === "timePerTaskMin" ? state.maxTimeMin : xKey === "costTotal" ? state.maxCost : Infinity;
    if (Number.isFinite(slaVal)) {
      const sx = Math.max(pad.left, Math.min(W - pad.right, mapX(slaVal)));
      ctx.save();
      ctx.fillStyle = colors.emerald;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(pad.left, pad.top, sx - pad.left, plotH);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = colors.emerald;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(sx, pad.top); ctx.lineTo(sx, H - pad.bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.emerald;
      ctx.font = "600 12px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = sx > W - pad.right - 95 ? "right" : "left";
      ctx.textBaseline = "top";
      ctx.fillText(xKey === "timePerTaskMin" ? `SLA ≤${slaVal}m` : `预算 ≤$${slaVal}`, sx > W - pad.right - 95 ? sx - 6 : sx + 6, pad.top + 4);
      ctx.restore();
    }

    // Pareto line
    if (state.showPareto) {
      const pModels = models.filter(m => pSet.has(m.id)).sort((a, b) => a[xKey] - b[xKey]);
      if (pModels.length >= 2) {
        ctx.save();
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 2;
        ctx.globalAlpha = state.hoveredCreator ? 0.35 : 0.85;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        pModels.forEach((m, i) => {
          const x = mapX(m[xKey]);
          const y = mapY(m.intelligenceIndex);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // Hover crosshair
    if (state.hoveredId) {
      const hm = models.find(m => m.id === state.hoveredId);
      if (hm) {
        const hx = mapX(hm[xKey]);
        const hy = mapY(hm.intelligenceIndex);
        ctx.save();
        ctx.strokeStyle = colors.muted;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.moveTo(pad.left, hy); ctx.lineTo(hx, hy); ctx.moveTo(hx, hy); ctx.lineTo(hx, H - pad.bottom); ctx.stroke();
        ctx.restore();
      }
    }

    // Bubble sizing helper
    const bubbleRadius = m => {
      if (state.bubble === "equal") return 6.5;
      if (state.bubble === "costTotal") {
        if (m.costTotal == null) return 5;
        const norm = (Math.log10(Math.max(0.08, m.costTotal)) - Math.log10(0.08)) / (Math.log10(35) - Math.log10(0.08));
        return 5 + Math.max(0, Math.min(1, norm)) * 12;
      }
      if (m.outputTokens == null) return 5;
      const norm = (m.outputTokens - 35000) / (350000 - 35000);
      return 5 + Math.max(0, Math.min(1, norm)) * 12;
    };

    const resolveCol = hex => (hex === "#1f1f1f" ? colors.fg : hex || colors.primary);
    plottedPoints = [];

    for (const m of models) {
      const x = mapX(m[xKey]);
      const y = mapY(m.intelligenceIndex);
      const r = bubbleRadius(m);
      const isPareto = pSet.has(m.id);
      const isPinned = state.pinnedIds.includes(m.id);
      const isHov = state.hoveredId === m.id;
      const meetsSla = (!Number.isFinite(state.maxTimeMin) || (m.timePerTaskMin != null && m.timePerTaskMin <= state.maxTimeMin))
        && (!Number.isFinite(state.maxCost) || (m.costTotal != null && m.costTotal <= state.maxCost));
      const dimmed = (state.hoveredCreator && m.creatorSlug !== state.hoveredCreator) || !meetsSla;

      plottedPoints.push({ model: m, x, y, r });

      ctx.save();
      ctx.globalAlpha = isHov ? 1 : dimmed ? 0.2 : 0.88;
      if (isPinned) {
        ctx.beginPath(); ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = colors.primary; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.fillStyle = resolveCol(m.creatorColor);
      ctx.strokeStyle = isHov ? colors.fg : colors.panel;
      ctx.lineWidth = isHov ? 2.2 : isPareto ? 2 : 1.4;

      if (m.isOpenWeights) {
        const s = r * 1.65;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x - s / 2, y - s / 2, s, s, 3) : ctx.rect(x - s / 2, y - s / 2, s, s);
        ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      if (isPareto) {
        const d = 3.2;
        ctx.fillStyle = colors.panel;
        ctx.beginPath(); ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // Smart non-overlapping labels
    if (state.showLabels) {
      const cands = plottedPoints.map(pt => ({
        pt,
        text: pt.model.shortName.replace(" (max)", "").replace(" (xhigh)", "").replace(" (high)", ""),
        prio: state.hoveredId === pt.model.id ? 100 : state.pinnedIds.includes(pt.model.id) ? 80 : pSet.has(pt.model.id) ? 60 : pt.model.rank <= 5 ? 50 : 20
      })).sort((a, b) => b.prio - a.prio);

      const placed = [];
      ctx.save();
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "middle";
      for (const it of cands) {
        const { pt, text } = it;
        const m = pt.model;
        if (state.hoveredCreator && m.creatorSlug !== state.hoveredCreator && !state.pinnedIds.includes(m.id)) continue;
        const tw = ctx.measureText(text).width + 6;
        const th = 16;
        const gap = pt.r + 5;
        const offsets = [
          { dx: gap, dy: -gap * 0.4, align: "left" },
          { dx: -gap, dy: -gap * 0.4, align: "right" },
          { dx: 0, dy: -(gap + 8), align: "center" },
          { dx: 0, dy: gap + 8, align: "center" }
        ];
        for (const off of offsets) {
          const lx = pt.x + off.dx;
          const ly = pt.y + off.dy;
          const left = off.align === "right" ? lx - tw : off.align === "center" ? lx - tw / 2 : lx;
          const right = left + tw;
          const top = ly - th / 2;
          const bottom = ly + th / 2;
          if (left < pad.left || right > W - pad.right || top < pad.top || bottom > H - pad.bottom) continue;
          if (placed.some(b => !(right < b.left - 2 || left > b.right + 2 || bottom < b.top - 2 || top > b.bottom + 2))) continue;
          placed.push({ left, right, top, bottom });
          ctx.textAlign = off.align;
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = colors.panel;
          ctx.strokeText(text, lx, ly);
          ctx.fillStyle = colors.fg;
          ctx.fillText(text, lx, ly);
          break;
        }
      }
      ctx.restore();
    }
  }

  function updateTooltip(pt, mx, my) {
    if (!pt) { tooltipEl.classList.add("hidden"); return; }
    const m = pt.model;
    const pinned = state.pinnedIds.includes(m.id);
    const badges = [];
    if (PARETO.timePerTaskMin.has(m.id)) badges.push(`<span class="tag tag-pareto">时间前沿</span>`);
    if (PARETO.costTotal.has(m.id)) badges.push(`<span class="tag tag-pareto">成本前沿</span>`);
    badges.push(m.isOpenWeights ? `<span class="tag tag-open">开源权重</span>` : `<span class="tag tag-prop">闭源 API</span>`);
    tooltipEl.innerHTML = `
      <div class="row-between" style="flex-wrap:nowrap;">
        <div class="row-wrap" style="gap:6px; min-width:0; flex-wrap:nowrap;">
          <span class="dot" style="background:${safeCreatorColor(m.creatorColor)}"></span>
          <span class="fw-600 truncate">${m.shortName}</span>
        </div>
        <span class="mono text-muted">#${m.rank ?? "—"}</span>
      </div>
      <div class="row-wrap" style="gap:4px;">${badges.join("")}<span class="tag">${m.creatorName} · ${m.country.toUpperCase()}</span></div>
      <div class="tt-grid">
        <span>智力指数</span><span class="fw-700">${m.intelligenceIndex.toFixed(1)}</span>
        <span>单任务耗时</span><span class="text-emerald">${fmtMin(m.timePerTaskMin)}</span>
        <span>单任务成本</span><span>${fmtCost(m.costTotal)}</span>
        <span>输出 Tokens</span><span>${fmtTokFull(m.outputTokens)}</span>
        <span>端到端速度</span><span>${fmtTps(m.effectiveTokensPerSec)} tok/s</span>
        <span>思考 Token 占比</span><span>${m.reasoningTokenShare != null ? `${(m.reasoningTokenShare * 100).toFixed(1)}%` : "—"}</span>
      </div>
      <div class="text-muted" style="padding-top:4px; border-top:1px solid var(--border);">${pinned ? "点击从对比栏移出" : "点击加入对比栏"}</div>
    `;
    tooltipEl.classList.remove("hidden");
    const cw = chartContainer.clientWidth;
    const ch = chartContainer.clientHeight;
    const tw = 274;
    const th = tooltipEl.offsetHeight || 195;
    let left = mx + 16;
    if (left + tw > cw - 8) left = Math.max(8, mx - tw - 16);
    const top = Math.max(8, Math.min(ch - th - 8, my - th / 2));
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function findClosest(mx, my) {
    let best = null;
    let bestD = Infinity;
    for (const pt of plottedPoints) {
      const d = Math.hypot(pt.x - mx, pt.y - my);
      if (d <= Math.max(16, pt.r + 6) && d < bestD) { bestD = d; best = pt; }
    }
    return best;
  }

  function renderLegend() {
    const leg = document.getElementById("chartLegend");
    leg.innerHTML = DATA.creators.map(c => {
      const hasAny = DATA.models.some(m => m.creatorSlug === c.slug && m.intelligenceIndex != null && m[state.xMetric] != null && state.enabledCountries.has(m.country));
      if (!hasAny) return "";
      const hidden = state.hiddenCreators.has(c.slug);
      return `<button type="button" data-creator="${c.slug}" aria-pressed="${!hidden}" class="legend-chip ${hidden ? "is-hidden" : ""}"><span class="dot" style="background:${safeCreatorColor(c.color)}"></span><span>${c.name}</span></button>`;
    }).join("");
    leg.querySelectorAll("[data-creator]").forEach(btn => {
      const slug = btn.dataset.creator;
      btn.addEventListener("click", () => {
        if (state.hiddenCreators.has(slug)) state.hiddenCreators.delete(slug);
        else state.hiddenCreators.add(slug);
        renderLegend();
        drawChart();
      });
      btn.addEventListener("pointerenter", () => { state.hoveredCreator = slug; drawChart(); });
      btn.addEventListener("pointerleave", () => { state.hoveredCreator = null; drawChart(); });
    });
  }

  // TAB 2: Cost, Token & Time/Speed Anatomy
  function renderBreakdown() {
    const mode = state.bMode;
    const sortKey = state.bSort;
    const titleEl = document.getElementById("breakdownTitle");
    const legEl = document.getElementById("breakdownLegend");
    const listEl = document.getElementById("breakdownList");

    let rows = [];
    if (mode === "cost") {
      titleEl.textContent = "单任务成本 5 项构成拆解（USD）";
      legEl.innerHTML = [
        ["--seg-answer", "Answer 输出"],
        ["--seg-reasoning", "Reasoning 思考"],
        ["--seg-cache-write", "Cache Write 缓存写"],
        ["--seg-cache-read", "Cache Read 缓存读"],
        ["--seg-non-cache", "Non-Cache 输入"]
      ].map(([v, l]) => `<span class="row-wrap" style="gap:5px; flex-wrap:nowrap;"><span class="swatch" style="background:var(${v})"></span>${l}</span>`).join("");
      rows = DATA.models.filter(m => m.costPerTask && m.costTotal != null).map(m => {
        const c = m.costPerTask;
        const total = m.costTotal;
        const cacheShare = ((c.cacheRead || 0) + (c.cacheWrite || 0)) / (total || 1);
        return {
          m, total, share: cacheShare, valueText: fmtCost(total),
          subText: `缓存占比 ${(cacheShare * 100).toFixed(0)}%`,
          segs: [
            { label: "Answer", val: c.answer || 0, color: "var(--seg-answer)" },
            { label: "Reasoning", val: c.reasoning || 0, color: "var(--seg-reasoning)" },
            { label: "Cache Write", val: c.cacheWrite || 0, color: "var(--seg-cache-write)" },
            { label: "Cache Read", val: c.cacheRead || 0, color: "var(--seg-cache-read)" },
            { label: "Non-Cache Input", val: c.nonCacheInput || 0, color: "var(--seg-non-cache)" }
          ]
        };
      });
    } else if (mode === "tokens") {
      titleEl.textContent = "单任务输出 Token 构成拆解（Reasoning 思考 vs Answer 回答）";
      legEl.innerHTML = [
        ["--seg-reasoning", "Reasoning 思考 Token"],
        ["--seg-answer", "Answer 回答 Token"]
      ].map(([v, l]) => `<span class="row-wrap" style="gap:5px; flex-wrap:nowrap;"><span class="swatch" style="background:var(${v})"></span>${l}</span>`).join("");
      rows = DATA.models.filter(m => m.tokensPerTask && m.outputTokens != null).map(m => {
        const t = m.tokensPerTask;
        const rShare = m.reasoningTokenShare || 0;
        return {
          m, total: m.outputTokens, share: rShare, valueText: fmtTok(m.outputTokens),
          subText: `思考占比 ${(rShare * 100).toFixed(0)}%`,
          segs: [
            { label: "Reasoning", val: t.reasoning || 0, color: "var(--seg-reasoning)" },
            { label: "Answer", val: t.answer || 0, color: "var(--seg-answer)" }
          ]
        };
      });
    } else {
      titleEl.textContent = "单任务耗时（min）与端到端吞吐速度（tok/s）";
      legEl.innerHTML = `<span class="row-wrap" style="gap:5px;"><span class="swatch" style="background:var(--primary)"></span>耗时越短越优（括号内为吞吐 tok/s）</span>`;
      rows = DATA.models.filter(m => m.timePerTaskMin != null).map(m => ({
        m, total: m.timePerTaskMin, share: m.effectiveTokensPerSec || 0,
        valueText: fmtMin(m.timePerTaskMin),
        subText: `${fmtTps(m.effectiveTokensPerSec)} tok/s`,
        segs: [{ label: "Time (min)", val: m.timePerTaskMin, color: safeCreatorColor(m.creatorColor) }]
      }));
    }

    rows.sort((a, b) => {
      if (sortKey === "totalDesc") return b.total - a.total;
      if (sortKey === "totalAsc") return a.total - b.total;
      if (sortKey === "shareDesc") return b.share - a.share;
      return (b.m.intelligenceIndex || 0) - (a.m.intelligenceIndex || 0);
    });

    const maxTotal = Math.max(...rows.map(r => r.total), 1);
    listEl.innerHTML = rows.map(r => `
      <div class="breakdown-row">
        <div class="row-wrap" style="gap:6px; flex-wrap:nowrap; min-width:0;">
          <span class="dot" style="background:${safeCreatorColor(r.m.creatorColor)}"></span>
          <span class="fw-600 truncate" title="${r.m.shortName}">${r.m.shortName}</span>
          <span class="mono text-muted" style="font-size:12px;">${r.m.intelligenceIndex != null ? r.m.intelligenceIndex.toFixed(1) : "—"}</span>
        </div>
        <div class="breakdown-track-wrap">
          <div class="breakdown-track">
            ${r.segs.map(s => {
              const pct = (s.val / maxTotal) * 100;
              return pct > 0.2 ? `<div class="breakdown-seg" style="width:${pct.toFixed(2)}%; background:${s.color};" title="${r.m.shortName} · ${s.label}: ${mode === "cost" ? fmtCost(s.val) : mode === "tokens" ? fmtTokFull(s.val) : fmtMin(s.val)}"></div>` : "";
            }).join("")}
          </div>
        </div>
        <div class="mono" style="text-align:right; white-space:nowrap; min-width:118px;">
          <span class="fw-600">${r.valueText}</span>
          <span class="text-muted" style="margin-left:6px; font-size:12px;">${r.subText}</span>
        </div>
      </div>
    `).join("");

    // Top 3 Time & Speed insights
    const wt = DATA.models.filter(m => m.intelligenceIndex != null && m.timePerTaskMin != null);
    const fastest3 = [...wt].sort((a, b) => a.timePerTaskMin - b.timePerTaskMin).slice(0, 3);
    const spm3 = [...wt].sort((a, b) => (b.scorePerMinute || 0) - (a.scorePerMinute || 0)).slice(0, 3);
    const tps3 = [...wt].sort((a, b) => (b.effectiveTokensPerSec || 0) - (a.effectiveTokensPerSec || 0)).slice(0, 3);

    document.getElementById("insightFastest").innerHTML = fastest3.map(m => `
      <div class="insight-row"><span class="fw-600 truncate">${m.shortName}</span><span class="mono fw-700 text-emerald">${fmtMin(m.timePerTaskMin)}</span></div>
    `).join("");
    document.getElementById("insightScorePerMin").innerHTML = spm3.map(m => `
      <div class="insight-row"><span class="fw-600 truncate">${m.shortName}</span><span class="mono fw-700 text-primary">${m.scorePerMinute.toFixed(2)} /m</span></div>
    `).join("");
    document.getElementById("insightTopTps").innerHTML = tps3.map(m => `
      <div class="insight-row"><span class="fw-600 truncate">${m.shortName}</span><span class="mono fw-700 text-emerald">${fmtTps(m.effectiveTokensPerSec)}</span></div>
    `).join("");
  }

  // TAB 3: Sub-Evaluations & Domain Capabilities Matrix
  function renderMatrix() {
    const isEvals = state.mView === "evals";
    const cols = isEvals ? EVAL_COLUMNS : CAP_COLUMNS;
    const getVal = (m, k) => (isEvals ? m.evaluations?.[k] : m.capabilities?.[k]);

    const head = document.getElementById("matrixHead");
    const body = document.getElementById("matrixBody");

    const allHeaders = [
      { key: "shortName", label: "模型", isText: true },
      { key: "intelligenceIndex", label: "智力指数", higher: true },
      ...cols
    ];

    head.innerHTML = `<tr>${allHeaders.map(h => {
      const active = state.mSortKey === h.key;
      const ariaSort = active ? (state.mSortDir === "asc" ? "ascending" : "descending") : "";
      return `<th scope="col" class="${h.isText ? "" : "num-col"}" ${ariaSort ? `aria-sort="${ariaSort}"` : ""}>
        <button type="button" data-msort="${h.key}"><span>${h.label}</span><span class="sort-icon" aria-hidden="true">▾</span></button>
      </th>`;
    }).join("")}</tr>`;

    head.querySelectorAll("[data-msort]").forEach(btn => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.msort;
        if (state.mSortKey === k) state.mSortDir = state.mSortDir === "desc" ? "asc" : "desc";
        else { state.mSortKey = k; state.mSortDir = k === "shortName" ? "asc" : "desc"; }
        renderMatrix();
      });
    });

    const colStats = {};
    for (const h of allHeaders) {
      if (h.isText) continue;
      const vals = DATA.models.map(m => h.key === "intelligenceIndex" ? m.intelligenceIndex : getVal(m, h.key)).filter(v => v != null);
      colStats[h.key] = {
        min: Math.min(...vals),
        max: Math.max(...vals),
        best: h.higher ? Math.max(...vals) : Math.min(...vals)
      };
    }

    const sorted = [...DATA.models].sort((a, b) => {
      const k = state.mSortKey;
      const mul = state.mSortDir === "asc" ? 1 : -1;
      if (k === "shortName") return mul * a.shortName.localeCompare(b.shortName);
      const va = k === "intelligenceIndex" ? a.intelligenceIndex : getVal(a, k);
      const vb = k === "intelligenceIndex" ? b.intelligenceIndex : getVal(b, k);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return mul * (va - vb);
    });

    body.innerHTML = sorted.map(m => {
      const cells = allHeaders.slice(1).map(h => {
        const val = h.key === "intelligenceIndex" ? m.intelligenceIndex : getVal(m, h.key);
        if (val == null) return `<td style="text-align:right;" class="text-muted">—</td>`;
        const st = colStats[h.key];
        const norm = (val - st.min) / (st.max - st.min || 1);
        const goodNorm = h.higher ? norm : 1 - norm;
        const pct = Math.round(goodNorm * 30 + 5);
        const isBest = val === st.best;
        const txt = h.key === "intelligenceIndex" ? val.toFixed(1) : h.fmt(val);
        return `<td style="text-align:right;"><span class="matrix-cell ${isBest ? "is-top" : ""}" style="background:color-mix(in srgb, var(--primary) ${pct}%, transparent);">${txt}</span></td>`;
      }).join("");
      return `
        <tr>
          <th scope="row" class="sticky-col">
            <button type="button" data-pin="${m.id}" style="display:inline-flex; align-items:center; gap:6px; border:0; background:transparent; cursor:pointer; padding:0; text-align:left;">
              <span class="dot" style="background:${safeCreatorColor(m.creatorColor)}"></span>
              <span class="fw-600">${m.shortName}</span>
            </button>
          </th>
          ${cells}
        </tr>
      `;
    }).join("");

    body.querySelectorAll("[data-pin]").forEach(btn => btn.addEventListener("click", () => togglePin(btn.dataset.pin)));
  }

  // TAB 4: Comparator & Camps
  function renderCompare() {
    const selWrap = document.getElementById("compareSelectors");
    const opts = DATA.models.filter(m => m.intelligenceIndex != null).map(m => `<option value="${m.id}">#${m.rank} ${m.shortName} (${m.intelligenceIndex.toFixed(1)} · ${fmtMin(m.timePerTaskMin)})</option>`).join("");
    selWrap.innerHTML = [0, 1, 2, 3].map(i => `
      <label class="stack-sm" style="gap:4px; min-width:0;">
        <span class="row-wrap text-muted" style="gap:6px; font-size:12px;">
          <span class="dot" style="background:var(${SERIES_TOKENS[i]})"></span>槽位 ${i + 1}
        </span>
        <select data-slot="${i}" class="select" style="width:100%;">
          <option value="">（留空）</option>${opts}
        </select>
      </label>
    `).join("");

    selWrap.querySelectorAll("select").forEach(sel => {
      const slot = Number(sel.dataset.slot);
      sel.value = state.pinnedIds[slot] || "";
      sel.addEventListener("change", () => {
        const next = [];
        selWrap.querySelectorAll("select").forEach(s => { if (s.value && !next.includes(s.value)) next.push(s.value); });
        if (next.length < 2) { showToast("请至少保留 2 款模型"); sel.value = state.pinnedIds[slot] || ""; return; }
        state.pinnedIds = next;
        updatePinnedBadge();
        renderCompare();
        renderAdvisor();
        syncTablePinButtons();
        drawChart();
      });
    });

    const selected = state.pinnedIds.map(id => MODEL_BY_ID[id]).filter(Boolean);
    renderRadar(selected);
    renderCompareBars(selected);
    renderCompareTable(selected);
    renderCamps();
  }

  function renderRadar(selected) {
    const scored = DATA.models.filter(m => m.intelligenceIndex != null);
    const maxI = Math.max(...scored.map(m => m.intelligenceIndex));
    const minI = Math.min(...scored.map(m => m.intelligenceIndex));
    const times = scored.map(m => m.timePerTaskMin).filter(Boolean);
    const costs = scored.map(m => m.costTotal).filter(Boolean);
    const toks = scored.map(m => m.outputTokens).filter(Boolean);

    const logNormInv = (v, arr) => {
      if (v == null || v <= 0) return 0.2;
      const mn = Math.log10(Math.min(...arr)), mx = Math.log10(Math.max(...arr));
      return 1 - (Math.log10(v) - mn) / (mx - mn || 1);
    };

    const axes = [
      { label: "智力指数", fn: m => (m.intelligenceIndex - minI) / (maxI - minI || 1) },
      { label: "时间效率", fn: m => logNormInv(m.timePerTaskMin, times) },
      { label: "成本效率", fn: m => logNormInv(m.costTotal, costs) },
      { label: "Token 效率", fn: m => logNormInv(m.outputTokens, toks) },
      { label: "代码/终端", fn: m => (((m.evaluations?.terminalBench41 || 0) + (m.evaluations?.frontiercode20 || 0)) / 2) / 0.65 },
      { label: "知识/低幻觉", fn: m => ((m.evaluations?.omniscienceAccuracy || 0) * 0.6 + (1 - (m.evaluations?.omniscienceHallucinationRate || 0.5)) * 0.4) }
    ];

    const size = 320, cx = 160, cy = 162, rad = 98;
    const ang = i => -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
    let rings = "";
    for (const lvl of [0.25, 0.5, 0.75, 1]) {
      rings += `<polygon points="${axes.map((_, i) => `${(cx + Math.cos(ang(i)) * rad * lvl).toFixed(1)},${(cy + Math.sin(ang(i)) * rad * lvl).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--border-strong)" stroke-width="1" />`;
    }
    let spokes = "", labels = "";
    axes.forEach((ax, i) => {
      const a = ang(i);
      spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * rad).toFixed(1)}" y2="${(cy + Math.sin(a) * rad).toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" />`;
      const lx = cx + Math.cos(a) * (rad + 22), ly = cy + Math.sin(a) * (rad + 18);
      const anchor = Math.cos(a) > 0.2 ? "start" : Math.cos(a) < -0.2 ? "end" : "middle";
      labels += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" fill="var(--muted)">${ax.label}</text>`;
    });
    const polys = selected.map((m, idx) => {
      const tok = SERIES_TOKENS[idx];
      const pts = axes.map((ax, i) => {
        const v = Math.max(0.08, Math.min(1, ax.fn(m)));
        return `${(cx + Math.cos(ang(i)) * rad * v).toFixed(1)},${(cy + Math.sin(ang(i)) * rad * v).toFixed(1)}`;
      }).join(" ");
      const dots = axes.map((ax, i) => {
        const v = Math.max(0.08, Math.min(1, ax.fn(m)));
        return `<circle cx="${(cx + Math.cos(ang(i)) * rad * v).toFixed(1)}" cy="${(cy + Math.sin(ang(i)) * rad * v).toFixed(1)}" r="3.5" fill="var(${tok})" stroke="var(--panel)" stroke-width="1.2" />`;
      }).join("");
      return `<polygon points="${pts}" fill="var(${tok})" fill-opacity="0.16" stroke="var(${tok})" stroke-width="2.2" />${dots}`;
    }).join("");

    document.getElementById("radarContainer").innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="六维综合能力雷达图">${rings}${spokes}${polys}${labels}</svg>`;
    document.getElementById("radarLegend").innerHTML = selected.map((m, i) => `<span class="row-wrap" style="gap:6px; flex-wrap:nowrap;"><span class="dot" style="background:var(${SERIES_TOKENS[i]})"></span>${m.shortName}</span>`).join("");
  }

  function renderCompareBars(selected) {
    const metrics = [
      { key: "intelligenceIndex", label: "智力指数", fmt: v => v.toFixed(1) },
      { key: "timePerTaskMin", label: "单任务耗时（越短越快）", fmt: fmtMin },
      { key: "costTotal", label: "单任务成本（越低越省）", fmt: fmtCost },
      { key: "effectiveTokensPerSec", label: "端到端速度（越高越快）", fmt: v => `${fmtTps(v)} tok/s` }
    ];
    document.getElementById("compareBars").innerHTML = metrics.map(mt => {
      const mx = Math.max(...selected.map(m => m[mt.key] || 0), 1);
      return `<div class="stack-sm" style="gap:6px;">
        <div class="text-muted" style="font-size:12px; font-weight:500;">${mt.label}</div>
        ${selected.map((m, i) => {
          const val = m[mt.key];
          const pct = val != null ? Math.max(4, (val / mx) * 100) : 0;
          return `<div class="bar-row"><span class="truncate">${m.shortName}</span><div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%; background:var(${SERIES_TOKENS[i]});"></div></div><span class="mono" style="text-align:right;">${val != null ? mt.fmt(val) : "—"}</span></div>`;
        }).join("")}
      </div>`;
    }).join("");
  }

  function renderCompareTable(selected) {
    const maxI = Math.max(...selected.map(m => m.intelligenceIndex ?? -1));
    const minT = Math.min(...selected.map(m => m.timePerTaskMin ?? 1e9));
    const minC = Math.min(...selected.map(m => m.costTotal ?? 1e9));
    const minTok = Math.min(...selected.map(m => m.outputTokens ?? 1e9));
    const maxTps = Math.max(...selected.map(m => m.effectiveTokensPerSec ?? -1));
    const maxV = Math.max(...selected.map(m => m.scorePerDollar ?? -1));
    document.getElementById("compareTableBody").innerHTML = selected.map((m, i) => `
      <tr>
        <td class="fw-600"><span class="dot" style="background:var(${SERIES_TOKENS[i]}); margin-right:6px;"></span>${m.shortName}</td>
        <td class="${m.intelligenceIndex === maxI ? "text-emerald fw-700" : ""}">${m.intelligenceIndex.toFixed(1)}</td>
        <td class="${m.timePerTaskMin === minT ? "text-emerald fw-700" : ""}">${fmtMin(m.timePerTaskMin)}</td>
        <td class="${m.costTotal === minC ? "text-emerald fw-700" : ""}">${fmtCost(m.costTotal)}</td>
        <td class="${m.outputTokens === minTok ? "text-emerald fw-700" : ""}">${fmtTok(m.outputTokens)}</td>
        <td class="${m.effectiveTokensPerSec === maxTps ? "text-emerald fw-700" : ""}">${fmtTps(m.effectiveTokensPerSec)}</td>
        <td class="${m.scorePerDollar === maxV ? "text-emerald fw-700" : ""}">${fmtRatio(m.scorePerDollar)}</td>
      </tr>
    `).join("");
  }

  function renderCamps() {
    const scored = DATA.models.filter(m => m.intelligenceIndex != null);
    const groups = [
      { label: "闭源 API 模型", list: scored.filter(m => !m.isOpenWeights) },
      { label: "开源权重模型", list: scored.filter(m => m.isOpenWeights) }
    ];
    document.getElementById("campLicenseSummary").innerHTML = groups.map(g => {
      const top = g.list[0];
      const avgI = g.list.reduce((s, m) => s + m.intelligenceIndex, 0) / (g.list.length || 1);
      const tList = g.list.filter(m => m.timePerTaskMin != null);
      const avgT = tList.reduce((s, m) => s + m.timePerTaskMin, 0) / (tList.length || 1);
      const cList = g.list.filter(m => m.costTotal != null);
      const avgC = cList.reduce((s, m) => s + m.costTotal, 0) / (cList.length || 1);
      return `
        <div class="insight-row" style="flex-direction:column; align-items:stretch; gap:4px;">
          <div class="row-between">
            <span class="fw-600">${g.label} (${g.list.length} 款)</span>
            <span class="mono fw-700 text-primary">均分 ${avgI.toFixed(1)}</span>
          </div>
          <div class="row-between text-muted">
            <span>领跑: ${top ? `${top.shortName} (${top.intelligenceIndex.toFixed(1)})` : "—"}</span>
            <span class="mono">均耗 ${avgT.toFixed(1)}m · 均价 $${avgC.toFixed(2)}</span>
          </div>
        </div>
      `;
    }).join("");

    const byC = new Map();
    for (const m of scored) {
      if (!byC.has(m.country)) byC.set(m.country, []);
      byC.get(m.country).push(m);
    }
    document.getElementById("campCountrySummary").innerHTML = [...byC.entries()]
      .sort((a, b) => b[1][0].intelligenceIndex - a[1][0].intelligenceIndex)
      .map(([code, list]) => `
        <div class="insight-row" style="flex-direction:column; align-items:flex-start; gap:3px;">
          <div class="row-between" style="width:100%;">
            <span class="fw-600">${COUNTRY_LABELS[code] || code.toUpperCase()}</span>
            <span class="tag">${list.length} 款</span>
          </div>
          <div class="mono fw-700" style="font-size:18px;">${list[0].intelligenceIndex.toFixed(1)}</div>
          <div class="text-muted truncate" style="width:100%;">${list[0].shortName}</div>
        </div>
      `).join("");
  }

  // TAB 5: Sortable Leaderboard
  const tbSearch = document.getElementById("tbSearch");
  const tbCreator = document.getElementById("tbCreatorFilter");
  const tbCountry = document.getElementById("tbCountryFilter");
  const tbOnlyOpen = document.getElementById("tbOnlyOpen");
  const tbOnlyProp = document.getElementById("tbOnlyProp");
  const tbOnlyPareto = document.getElementById("tbOnlyPareto");
  const tbCount = document.getElementById("tbResultCount");
  const table = document.getElementById("aa-table");
  const tbody = document.getElementById("aaTableBody");
  const sortStatus = document.getElementById("sortStatus");
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  function renderTable() {
    tbCreator.innerHTML = `<option value="all">全部厂商</option>` + DATA.creators.map(c => `<option value="${c.slug}">${c.name}</option>`).join("");
    tbCountry.innerHTML = `<option value="all">全部国家/地区</option>` + DATA.countries.map(c => `<option value="${c.code}">${COUNTRY_LABELS[c.code] || c.label}</option>`).join("");

    tbody.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const m of DATA.models) {
      const tr = document.createElement("tr");
      tr.dataset.id = m.id;
      tr.dataset.creator = m.creatorSlug;
      tr.dataset.country = m.country;
      tr.dataset.open = m.isOpenWeights ? "1" : "0";
      tr.dataset.pareto = (PARETO.timePerTaskMin.has(m.id) || PARETO.costTotal.has(m.id)) ? "1" : "0";
      tr.dataset.search = `${m.shortName} ${m.name} ${m.creatorName} ${m.country}`.toLowerCase();

      const badges = [];
      badges.push(m.isOpenWeights ? `<span class="tag tag-open">开源</span>` : `<span class="tag tag-prop">闭源</span>`);
      if (PARETO.timePerTaskMin.has(m.id)) badges.push(`<span class="tag tag-pareto">时间前沿</span>`);
      if (PARETO.costTotal.has(m.id)) badges.push(`<span class="tag tag-pareto">成本前沿</span>`);
      const pinned = state.pinnedIds.includes(m.id);

      tr.innerHTML = `
        <td data-value="${m.rank ?? 999}" class="mono text-muted" style="text-align:right;">${m.rank != null ? `#${m.rank}` : "—"}</td>
        <th scope="row" class="sticky-col" data-value="${m.shortName}">
          <div class="row-wrap" style="gap:6px; min-width:220px;">
            <span class="dot" style="background:${safeCreatorColor(m.creatorColor)}"></span>
            <span class="fw-600">${m.shortName}</span>
            ${badges.join("")}
          </div>
        </th>
        <td data-value="${m.creatorName}" style="white-space:nowrap;" class="text-muted">${m.creatorName} · ${m.country.toUpperCase()}</td>
        <td data-value="${m.intelligenceIndex ?? -1}" class="mono fw-600" style="text-align:right;">${m.intelligenceIndex != null ? m.intelligenceIndex.toFixed(1) : "—"}</td>
        <td data-value="${m.timePerTaskMin ?? 1e9}" class="mono" style="text-align:right;">${fmtMin(m.timePerTaskMin)}</td>
        <td data-value="${m.costTotal ?? 1e9}" class="mono" style="text-align:right;">${fmtCost(m.costTotal)}</td>
        <td data-value="${m.outputTokens ?? 1e9}" class="mono text-muted" style="text-align:right;">${fmtTokFull(m.outputTokens)}</td>
        <td data-value="${m.effectiveTokensPerSec ?? -1}" class="mono text-muted" style="text-align:right;">${fmtTps(m.effectiveTokensPerSec)}</td>
        <td data-value="${m.scorePerMinute ?? -1}" class="mono" style="text-align:right;">${m.scorePerMinute != null ? m.scorePerMinute.toFixed(2) : "—"}</td>
        <td data-value="${m.scorePerDollar ?? -1}" class="mono" style="text-align:right;">${fmtRatio(m.scorePerDollar)}</td>
        <td style="text-align:center;">
          <button type="button" data-table-pin="${m.id}" aria-pressed="${pinned}" class="chip-toggle" style="padding:2px 8px;">${pinned ? "已选" : "+对比"}</button>
        </td>
      `;
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    tbody.querySelectorAll("[data-table-pin]").forEach(btn => btn.addEventListener("click", () => togglePin(btn.dataset.tablePin)));
    for (const h of table.tHead.rows[0].cells) h.removeAttribute("aria-sort");
    table.tHead.rows[0].cells[0].setAttribute("aria-sort", "ascending");
    applyTableFilters();
  }

  function syncTablePinButtons() {
    tbody.querySelectorAll("[data-table-pin]").forEach(btn => {
      const pinned = state.pinnedIds.includes(btn.dataset.tablePin);
      btn.setAttribute("aria-pressed", String(pinned));
      btn.textContent = pinned ? "已选" : "+对比";
    });
  }

  function applyTableFilters() {
    const q = tbSearch.value.trim().toLowerCase();
    const cr = tbCreator.value;
    const ct = tbCountry.value;
    const out = [];
    for (const tr of tbody.rows) {
      const ok =
        (!q || tr.dataset.search.includes(q)) &&
        (cr === "all" || tr.dataset.creator === cr) &&
        (ct === "all" || tr.dataset.country === ct) &&
        (!state.tFilters.open || tr.dataset.open === "1") &&
        (!state.tFilters.prop || tr.dataset.open === "0") &&
        (!state.tFilters.pareto || tr.dataset.pareto === "1");
      tr.hidden = !ok;
      if (ok) out.push(MODEL_BY_ID[tr.dataset.id]);
    }
    tbCount.textContent = `显示 ${out.length} / ${DATA.models.length} 款`;
    return out;
  }

  function sortBy(button) {
    const th = button.closest("th");
    const direction = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
    for (const h of table.tHead.rows[0].cells) h.removeAttribute("aria-sort");
    th.setAttribute("aria-sort", direction);
    const idx = th.cellIndex;
    const type = th.dataset.type;
    const factor = direction === "ascending" ? 1 : -1;
    const keyed = [...tbody.rows].map(row => ({ row, val: row.cells[idx].dataset.value ?? row.cells[idx].textContent.trim() }));
    keyed.sort((a, b) => factor * (type === "number" ? Number(a.val) - Number(b.val) : collator.compare(a.val, b.val)));
    for (const { row } of keyed) {
      if (typeof tbody.moveBefore === "function") tbody.moveBefore(row, null);
      else tbody.appendChild(row);
    }
    sortStatus.textContent = `已按 ${button.textContent.trim()} ${direction === "ascending" ? "升序" : "降序"}排列，共 ${keyed.length} 行`;
  }

  function renderAll(resetFilters = false) {
    renderHeaderAndKpis();
    if (resetFilters) buildCountryFilters();
    renderLegend();
    renderAdvisor();
    renderBreakdown();
    renderMatrix();
    renderCompare();
    renderTable();
    updatePinnedBadge();
    requestAnimationFrame(drawChart);
  }

  // Event bindings
  document.getElementById("btnJumpCompare").addEventListener("click", () => activateTab(document.getElementById("tab-compare"), true));
  document.getElementById("btnExportCsv").addEventListener("click", () => exportCsv(DATA.models, "artificialanalysis-v5.1.1-all.csv"));
  document.getElementById("btnExportJson").addEventListener("click", () => {
    triggerDownload("artificialanalysis-v5.1.1.json", JSON.stringify(DATA, null, 2), "application/json");
    showToast("已导出完整 Artificial Analysis JSON");
  });

  const btnFilters = document.getElementById("btnToggleFilters");
  const secCtrls = document.getElementById("frontierSecondaryControls");
  btnFilters.addEventListener("click", () => {
    const exp = btnFilters.getAttribute("aria-expanded") === "true";
    btnFilters.setAttribute("aria-expanded", String(!exp));
    secCtrls.classList.toggle("collapsed-mobile", exp);
  });

  document.querySelectorAll("[data-xmetric]").forEach(b => b.addEventListener("click", () => {
    state.xMetric = b.dataset.xmetric;
    document.querySelectorAll("[data-xmetric]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderLegend();
    drawChart();
  }));
  document.querySelectorAll("[data-scale]").forEach(b => b.addEventListener("click", () => {
    state.scale = b.dataset.scale;
    document.querySelectorAll("[data-scale]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    drawChart();
  }));
  document.querySelectorAll("[data-bubble]").forEach(b => b.addEventListener("click", () => {
    state.bubble = b.dataset.bubble;
    document.querySelectorAll("[data-bubble]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    drawChart();
  }));
  document.querySelectorAll("[data-license]").forEach(b => b.addEventListener("click", () => {
    state.license = b.dataset.license;
    document.querySelectorAll("[data-license]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    drawChart();
  }));
  document.getElementById("togglePareto").addEventListener("click", e => { state.showPareto = !state.showPareto; e.currentTarget.setAttribute("aria-pressed", String(state.showPareto)); drawChart(); });
  document.getElementById("toggleLabels").addEventListener("click", e => { state.showLabels = !state.showLabels; e.currentTarget.setAttribute("aria-pressed", String(state.showLabels)); drawChart(); });

  document.querySelectorAll(".sla-time").forEach(b => b.addEventListener("click", () => {
    state.maxTimeMin = b.dataset.time === "inf" ? Infinity : Number(b.dataset.time);
    document.querySelectorAll(".sla-time").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderAdvisor();
    drawChart();
  }));
  document.querySelectorAll(".sla-cost").forEach(b => b.addEventListener("click", () => {
    state.maxCost = b.dataset.cost === "inf" ? Infinity : Number(b.dataset.cost);
    document.querySelectorAll(".sla-cost").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderAdvisor();
    drawChart();
  }));

  canvas.addEventListener("pointermove", e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const pt = findClosest(mx, my);
    const nextId = pt ? pt.model.id : null;
    if (nextId !== state.hoveredId) { state.hoveredId = nextId; drawChart(); }
    canvas.style.cursor = pt ? "pointer" : "crosshair";
    updateTooltip(pt, mx, my);
  });
  canvas.addEventListener("pointerleave", () => { state.hoveredId = null; updateTooltip(null, 0, 0); drawChart(); });
  canvas.addEventListener("click", e => {
    const rect = canvas.getBoundingClientRect();
    const pt = findClosest(e.clientX - rect.left, e.clientY - rect.top);
    if (pt) togglePin(pt.model.id);
  });

  document.querySelectorAll("[data-bmode]").forEach(b => b.addEventListener("click", () => {
    state.bMode = b.dataset.bmode;
    document.querySelectorAll("[data-bmode]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderBreakdown();
  }));
  document.getElementById("bSortSelect").addEventListener("change", e => { state.bSort = e.target.value; renderBreakdown(); });

  document.querySelectorAll("[data-mview]").forEach(b => b.addEventListener("click", () => {
    state.mView = b.dataset.mview;
    state.mSortKey = "intelligenceIndex";
    state.mSortDir = "desc";
    document.querySelectorAll("[data-mview]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderMatrix();
  }));

  document.querySelectorAll(".cmp-preset").forEach(b => b.addEventListener("click", () => {
    state.pinnedIds = resolvePresetIds(b.dataset.preset);
    updatePinnedBadge();
    renderCompare();
    renderAdvisor();
    syncTablePinButtons();
    drawChart();
    showToast(`已切换预设: ${b.textContent}`);
  }));

  tbSearch.addEventListener("input", applyTableFilters);
  tbCreator.addEventListener("change", applyTableFilters);
  tbCountry.addEventListener("change", applyTableFilters);
  tbOnlyOpen.addEventListener("click", () => {
    state.tFilters.open = !state.tFilters.open;
    if (state.tFilters.open) { state.tFilters.prop = false; tbOnlyProp.setAttribute("aria-pressed", "false"); }
    tbOnlyOpen.setAttribute("aria-pressed", String(state.tFilters.open));
    applyTableFilters();
  });
  tbOnlyProp.addEventListener("click", () => {
    state.tFilters.prop = !state.tFilters.prop;
    if (state.tFilters.prop) { state.tFilters.open = false; tbOnlyOpen.setAttribute("aria-pressed", "false"); }
    tbOnlyProp.setAttribute("aria-pressed", String(state.tFilters.prop));
    applyTableFilters();
  });
  tbOnlyPareto.addEventListener("click", () => {
    state.tFilters.pareto = !state.tFilters.pareto;
    tbOnlyPareto.setAttribute("aria-pressed", String(state.tFilters.pareto));
    applyTableFilters();
  });
  document.getElementById("tbExportFiltered").addEventListener("click", () => exportCsv(applyTableFilters(), "artificialanalysis-v5.1.1-filtered.csv"));

  table.addEventListener("command", event => { if (event.command === "--sort") sortBy(event.source); });
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    for (const btn of table.tHead.querySelectorAll('button[command="--sort"]')) btn.addEventListener("click", () => sortBy(btn));
  }

  const btnRefresh = document.getElementById("btnRefreshLive");
  btnRefresh.addEventListener("click", async () => {
    if (location.protocol === "file:") {
      showToast("请通过 python src/server.py 启动展示台后使用实时同步");
      return;
    }
    const lbl = btnRefresh.querySelector("span");
    const prev = lbl.textContent;
    btnRefresh.disabled = true;
    lbl.textContent = "同步中...";
    try {
      const res = await fetch("/api/artificialanalysis/refresh", { method: "POST" });
      const payload = await res.json();
      if (!res.ok || !payload.ok || !payload.data) throw new Error(payload.error || `HTTP ${res.status}`);
      ingestData(payload.data, true);
      renderAll(true);
      showToast(`已同步最新 ${payload.data.meta.benchmark}（${payload.data.models.length} 款模型）`);
    } catch (err) {
      showToast(`同步失败: ${err.message}`);
    } finally {
      btnRefresh.disabled = false;
      lbl.textContent = prev;
    }
  });

  // Boot
  initTheme();
  ingestData(FALLBACK_DATA, true);
  renderAll(true);

  if (location.protocol !== "file:") {
    fetch("/api/artificialanalysis")
      .then(res => (res.ok ? res : fetch("./data/artificialanalysis.json")))
      .then(res => (res.ok ? res.json() : null))
      .then(remote => {
        if (remote && Array.isArray(remote.models) && remote.models.length > 0) {
          if (remote.static_mode && btnRefresh) btnRefresh.hidden = true;
          ingestData(remote, true);
          renderAll(true);
        }
      })
      .catch(() => {});
  }

  new ResizeObserver(() => {
    if (state.activeTab === "panel-frontier") drawChart();
  }).observe(chartContainer);
})();
