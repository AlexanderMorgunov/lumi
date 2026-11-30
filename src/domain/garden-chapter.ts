import type {
  DialogueSpeaker,
  LevelDefinition,
  ReferenceObject,
} from './levels';
import { stationPeople, type ParticipantId } from './station-chapter';

export const gardenEpisodes = {
  'chapter-03-01': {
    id: 'chapter-03-01',
    noun: 'wet',
    article: '',
    title: 'Под стеклом',
    quest: 'Опиши состояние зонта и найденного ключа.',
    reward: 'Первая находка',
  },
  'chapter-03-02': {
    id: 'chapter-03-02',
    noun: 'tag',
    article: '',
    title: 'Две бирки',
    quest: 'Попроси бирку с нужным признаком.',
    reward: 'Бирки для находок',
  },
  'chapter-03-03': {
    id: 'chapter-03-03',
    noun: 'umbrella',
    article: '',
    title: 'Зонт у двери',
    quest: 'Покажи Сане её зонт.',
    reward: 'Зонт вернулся к Сане',
  },
  'chapter-03-04': {
    id: 'chapter-03-04',
    noun: 'boxes',
    article: '',
    title: 'Ящики к выходу',
    quest: 'Укажи на нужную пару ящиков.',
    reward: 'Выход на аллею',
  },
  'chapter-03-05': {
    id: 'chapter-03-05',
    noun: 'bag',
    article: '',
    title: 'Твоя сумка',
    quest: 'Подпиши вещи от разных участников разговора.',
    reward: 'Ключ у Тика',
  },
} as const;

type GardenId = keyof typeof gardenEpisodes;
type Line = readonly [DialogueSpeaker, string];
type Part = {
  suffix: string;
  title: string;
  answer: string;
  wrong?: Readonly<Record<string, string>>;
  mistakes?: LevelDefinition['mistakes'];
  speaker: ParticipantId;
  recipient: ParticipantId;
  objects: readonly ReferenceObject[];
  focus?: string;
  quest: string;
  task: readonly Line[];
  success: readonly Line[];
  rule: string;
  result?: string;
  outcome?: LevelDefinition['referenceOutcome'];
  guided?: boolean;
};

function gardenEpisode(id: GardenId, parts: readonly Part[]): LevelDefinition {
  function build(index: number): LevelDefinition {
    const part = parts[index]!;
    const answer = part.answer.split(' ');
    const wrong = Object.entries(part.wrong ?? {});
    const distractors = [
      ...new Set(wrong.flatMap(([phrase]) => phrase.split(' '))),
    ].filter((word) => !answer.includes(word));
    const columns = answer.length > 2 ? 9 : 7;
    const left = Math.floor((columns - answer.length) / 2);
    const positions = [
      { x: columns - 2, y: 2 },
      { x: 1, y: 3 },
      { x: columns - 2, y: 4 },
      { x: 2, y: 4 },
    ];
    const success = part.success;
    return {
      id: index === 0 ? id : `${id}-${part.suffix}`,
      revision: 1,
      setting: id === 'chapter-03-05' ? 'alley' : 'greenhouse',
      referenceOutcome: part.outcome,
      continuation: index + 1 < parts.length ? build(index + 1) : undefined,
      columns,
      rows: 6,
      walls: [],
      slots: answer.map((_, i) => ({ x: left + i, y: 1 })),
      start: part.guided
        ? { x: left + answer.length - 1, y: 3 }
        : { x: Math.floor(columns / 2), y: 5 },
      pieces: [...answer, ...distractors].map((word, i) => ({
        id: `word-${i}`,
        kind: 'word',
        word,
        ...(i >= answer.length
          ? { x: 3 + (i - answer.length) * 2, y: 4 }
          : part.guided
            ? { x: left + i, y: i === answer.length - 1 ? 2 : 1 }
            : positions[(i + (index % answer.length)) % answer.length]!),
      })),
      message: {
        speaker: part.speaker,
        recipient: part.recipient,
        intent: 'label-context',
        people: stationPeople,
      },
      reference: {
        objects: part.objects,
        indicatedId: part.focus ?? null,
        markerLabel: 'Предмет задачи',
      },
      answers: [
        { words: answer, goal: true, effect: { type: 'record-message' } },
        ...wrong.map(([phrase, feedback]) => ({
          words: phrase.split(' '),
          goal: false,
          feedback,
        })),
      ],
      mistakes: part.mistakes ?? [],
      presentation: {
        title: part.title,
        noun: gardenEpisodes[id].noun,
        quest: part.quest,
        introduction: part.task.map(([, text]) => text),
        success: success.map(([, text]) => text),
        speakers: {
          task: part.task.map(([speaker]) => speaker),
          success: success.map(([speaker]) => speaker),
        },
        rule: part.rule,
        hint: `Собери ${part.answer} и передай сообщение.`,
        result: part.result,
        destination: 'register',
      },
    };
  }
  return build(0);
}

const item = (
  id: string,
  noun: string,
  label: string,
  count?: 2,
  detail?: ReferenceObject['detail'],
): ReferenceObject => ({ id, noun, label, count, detail });
const conditionRule =
  'Прилагательное описывает признак или состояние. Wet — мокрый, dry — сухой. В предложении The umbrella is wet («Зонт мокрый») сначала называем предмет, затем ставим is и описание. The указывает на зонт, о котором оба уже знают.';
const tagsRule =
  'Прилагательное может стоять прямо перед названием предмета: an old tag — старая бирка, a new tag — новая бирка. В просьбе об одном любом подходящем предмете выбираем a/an по первому звуку следующего слова. Old начинается с гласного звука, new — с согласного.';
const pointRule =
  'This и that помогают указать на один предмет. This umbrella — этот зонт рядом с говорящим. That umbrella — тот зонт дальше от него. Смотрим оттуда, где находится автор фразы. Перед this/that в этих подписях артикль не нужен.';
const groupsRule =
  'These указывает на несколько предметов рядом с говорящим, those — на несколько предметов дальше. Эти слова сочетаются с множественным числом: these boxes, those boxes. В полном предложении используем are: These are boxes. Прилагательное не меняется: a dry box, dry boxes.';
const belongingsRule =
  'My обозначает принадлежность тому, кто говорит. Your обозначает принадлежность тому, к кому обращаются. Ставим эти слова перед названием вещи: my bag — моя сумка, your bag — твоя сумка. Артикль в этих подписях не добавляем.';

const oldTags = item('old-tags', 'tag', 'Старые бирки', 2);
const newTags = item('new-tags', 'tag', 'Новые бирки', 2);
const closeUmbrella = item(
  'bench-umbrella',
  'umbrella',
  'Ближняя стойка · у стола',
);
const farUmbrella = item(
  'door-umbrella',
  'umbrella',
  'Дальняя стойка · у двери',
  undefined,
  'knot',
);
const nearBoxes = item(
  'near-boxes',
  'box',
  'Рядом с Люми · два сухих ящика',
  2,
);
const farBoxes = item('far-boxes', 'box', 'Дальняя полка · два сырых ящика', 2);
const tikBag = item(
  'tik-bag',
  'bag',
  'Сумка Тика · шов на кармане',
  undefined,
  'seam',
);
const lumiBag = item('lumi-bag', 'bag', 'Сумка Люми · гладкий карман');

export const gardenLevels = {
  'chapter-03-01': gardenEpisode('chapter-03-01', [
    {
      suffix: 'umbrella',
      title: 'Под стеклом',
      answer: 'the umbrella is wet',
      guided: true,
      speaker: 'iva',
      recipient: 'lumi',
      objects: [
        item(
          'wet-umbrella',
          'umbrella',
          'Раскрытый зонт · с ткани капает',
          undefined,
          'drops',
        ),
      ],
      focus: 'wet-umbrella',
      quest: 'Помоги Иве описать мокрый зонт.',
      rule: conditionRule,
      wrong: {
        'the umbrella is dry':
          'Dry значит «сухой». С этого зонта ещё капает вода.',
      },
      task: [
        [
          'tik',
          'Я положил список на сухое место. Только оно, похоже, было сухим до меня.',
        ],
        [
          'iva',
          'Подвинь таз, пожалуйста. Вон с того зонта ещё течёт. Я Ива. Вы как раз дошли до садов, а дальше через мост сейчас не пройти.',
        ],
        [
          'iva',
          'Прилагательное описывает предмет. Wet значит «мокрый», dry — «сухой». Скажем про зонт: The umbrella is wet. В рамке уже почти всё готово. Подтолкни wet вверх.',
        ],
      ],
      success: [
        ['iva', 'Зонт мокрый. Вот теперь капли попадут в таз.'],
        ['lumi', 'Тик, погоди с биркой. Я кое-что заметил на другом подносе.'],
      ],
      result: 'Таз под зонтом',
    },
    {
      suffix: 'key',
      title: 'Ключ на подносе',
      answer: 'the key is wet',
      speaker: 'lumi',
      recipient: 'tik',
      objects: [
        item(
          'wheel-key',
          'key',
          'Ключ на подносе · капли воды',
          undefined,
          'wet-wheel',
        ),
      ],
      focus: 'wheel-key',
      quest: 'Сообщи Тику полным предложением о состоянии ключа.',
      rule: conditionRule,
      wrong: {
        'the key is dry':
          'Фраза построена верно, но на ключе видны капли. Dry значит «сухой».',
      },
      task: [
        ['tik', 'Для ключа уже есть бумажная бирка. Сейчас привяжу.'],
        [
          'lumi',
          'Прежде чем Тик возьмёт бирку, скажу ему, в каком состоянии ключ.',
        ],
      ],
      success: [
        [
          'tik',
          'Точно, сначала вытру. Смотри, на головке выбито колесо. Отложу его в лоток для мельницы.',
        ],
        ['lumi', 'Колесо хорошо видно. Запомню.'],
      ],
      result: 'Ключ вытерт и отложен в лоток «На мельницу»',
      outcome: {
        id: 'wheel-key',
        label: 'Сухой ключ · лоток для мельницы',
        location: 'selected',
        detail: 'wheel',
      },
    },
  ]),
  'chapter-03-02': gardenEpisode('chapter-03-02', [
    {
      suffix: 'old',
      title: 'Две бирки',
      answer: 'an old tag',
      speaker: 'iva',
      recipient: 'tik',
      objects: [oldTags, newTags],
      quest: 'Попроси для Ивы одну любую старую бирку.',
      rule: tagsRule,
      wrong: {
        'a new tag': 'Это просьба о новой бирке. Иве подойдёт любая старая.',
      },
      mistakes: [
        {
          words: ['a', 'old', 'tag'],
          reason: 'article',
          feedback:
            'После артикля идёт old. Оно начинается с гласного звука, поэтому нужен an.',
        },
      ],
      task: [
        [
          'iva',
          'Нужна одна старая бирка. Любая из этой стопки. На обороте ещё можно писать.',
        ],
        [
          'tik',
          'А я уже хотел завести для старых бирок отдельные новые бирки.',
        ],
        [
          'iva',
          'Tag — бирка. The tag is old сообщает о бирке. An old tag — просто «старая бирка». Перед названием предмета old стоит сразу после артикля. Old начинается с гласного звука, поэтому an. Собери просьбу по образцу.',
        ],
      ],
      success: [
        ['iva', 'Спасибо. Теперь нужна другая бирка, для чистого лотка.'],
      ],
      result: 'Старая бирка на столе Ивы',
    },
    {
      suffix: 'new',
      title: 'Бирка для чистого лотка',
      answer: 'a new tag',
      speaker: 'iva',
      recipient: 'tik',
      objects: [oldTags, newTags],
      quest: 'Передай от Ивы просьбу об одной любой новой бирке.',
      rule: tagsRule,
      wrong: {
        'an old tag':
          'Фраза верна, но просит старую бирку. Для чистого лотка Ива попросила новую.',
      },
      mistakes: [
        {
          words: ['an', 'new', 'tag'],
          reason: 'article',
          feedback:
            'New начинается с согласного звука /n/. В этой просьбе нужна форма a.',
        },
      ],
      task: [
        ['iva', 'Для чистого лотка возьмём одну новую бирку. New — новый.'],
        [
          'tik',
          'Новые все одинаковые. Достаточно сказать, какую из двух стопок взять.',
        ],
      ],
      success: [
        [
          'tik',
          'Взял одну новую. Стол свободен, можно звать тех, кто пришёл за вещами.',
        ],
      ],
      result: 'Новая бирка на чистом лотке',
    },
  ]),
  'chapter-03-03': gardenEpisode('chapter-03-03', [
    {
      suffix: 'this',
      title: 'Зонт у двери',
      answer: 'this umbrella',
      guided: true,
      speaker: 'iva',
      recipient: 'sana',
      objects: [closeUmbrella, farUmbrella],
      focus: 'bench-umbrella',
      quest: 'Покажи Сане зонт рядом с Ивой.',
      rule: pointRule,
      wrong: {
        'that umbrella':
          'That указывало бы на дальний зонт у двери. Ива показывает на тот, что рядом.',
      },
      task: [
        ['sana', 'Я Сана. Пришла за зонтом. У моего ручка с узелком.'],
        [
          'iva',
          'Вот два зонта. Ближний можно показать словами this umbrella. This указывает на предмет рядом с тем, кто говорит. Собери фразу от моего лица.',
        ],
      ],
      success: [
        [
          'sana',
          'Ближний без узелка. Покажи тот у двери. Отсюда я ручку не разгляжу.',
        ],
      ],
    },
    {
      suffix: 'that',
      title: 'Стойка у двери',
      answer: 'that umbrella',
      speaker: 'lumi',
      recipient: 'sana',
      objects: [closeUmbrella, farUmbrella],
      focus: 'door-umbrella',
      quest: 'Из-за стола покажи Сане зонт у дальней двери.',
      rule: pointRule,
      wrong: {
        'this umbrella':
          'This указывает на близкий предмет. От Люми зонт у двери дальше, чем зонт у стола.',
      },
      task: [
        [
          'iva',
          'Когда предмет дальше от говорящего, можно указать на него словом that.',
        ],
        ['lumi', 'Мы пока у стола. Покажу Сане зонт под крючком у двери.'],
      ],
      success: [['sana', 'Да, вижу, что ты показываешь. Подойдём к двери.']],
    },
    {
      suffix: 'moved',
      title: 'Теперь возле двери',
      answer: 'this umbrella',
      speaker: 'lumi',
      recipient: 'sana',
      objects: [
        { ...closeUmbrella, label: 'Дальняя стойка · у стола' },
        { ...farUmbrella, label: 'Рядом с Люми · у двери' },
      ],
      focus: 'door-umbrella',
      quest: 'Покажи Сане тот же зонт. Теперь Люми стоит прямо у двери.',
      rule: pointRule,
      wrong: {
        'that umbrella':
          'Люми подошёл к этому зонту. Теперь зонт у двери рядом с ним.',
      },
      task: [
        [
          'sana',
          'Подошли. Один зонт прямо перед нами. Покажи его ещё раз, пока я смотрю на ручку.',
        ],
      ],
      success: [
        [
          'sana',
          'Вот и узелок. Это мой зонт. Когда соберёте ящики, покажу вам знаки на аллее.',
        ],
      ],
      result: 'Сана забрала свой зонт',
      outcome: {
        id: 'door-umbrella',
        label: 'Зонт с узелком · у Саны',
        location: 'selected',
        detail: 'knot',
      },
    },
  ]),
  'chapter-03-04': gardenEpisode('chapter-03-04', [
    {
      suffix: 'near',
      title: 'Ящики к выходу',
      answer: 'these are boxes',
      guided: true,
      speaker: 'sana',
      recipient: 'lumi',
      objects: [nearBoxes, farBoxes],
      focus: 'near-boxes',
      quest: 'Собери полное сообщение Саны о ближней группе.',
      rule: groupsRule,
      wrong: {
        'those are boxes':
          'Those относится к группе дальше от Саны. Сейчас она показывает на ближние ящики.',
      },
      task: [
        [
          'lev',
          'Я Лев. Отнесём ящики на аллею, в них сложим старые крепления.',
        ],
        [
          'sana',
          'У каждой полки по два ящика. These указывает на несколько предметов рядом, those — дальше. Для ближних скажу: These are boxes. В группе несколько ящиков, поэтому are.',
        ],
      ],
      success: [
        ['sana', 'Ближняя пара отмечена. Теперь обратим внимание на дальнюю.'],
      ],
    },
    {
      suffix: 'far',
      title: 'Дальняя полка',
      answer: 'those are boxes',
      speaker: 'lumi',
      recipient: 'lev',
      objects: [nearBoxes, farBoxes],
      focus: 'far-boxes',
      quest:
        'Скажи Льву, что на дальней полке стоят ящики. Собери полное предложение.',
      rule: groupsRule,
      wrong: {
        'these are boxes':
          'С these речь шла бы о ближней группе. Сейчас указываем на дальнюю полку.',
      },
      task: [['lumi', 'Лев, смотри на дальнюю полку. Назову, что там стоит.']],
      success: [['lev', 'Вижу. Дальние пусть сохнут. Можем забрать ближние.']],
    },
    {
      suffix: 'carry',
      title: 'Какие ящики взять',
      answer: 'these boxes',
      speaker: 'lumi',
      recipient: 'lev',
      objects: [nearBoxes, farBoxes],
      focus: 'near-boxes',
      quest: 'Подпиши пару, которую Лев возьмёт с собой.',
      rule: groupsRule,
      wrong: {
        'those boxes':
          'Это подпись для дальней пары. Лев попросил ближние ящики.',
      },
      task: [
        ['lev', 'Возьмём два ближних. Вторую пару оставим сохнуть.'],
        [
          'iva',
          'Сухой ящик — a dry box. Сухие ящики — dry boxes. У существительного меняется число, dry остаётся прежним. Люми, укажи Льву на ближнюю пару короткой подписью.',
        ],
      ],
      success: [['lev', 'Ближние ящики забрал. Идём на аллею.']],
      result: 'Лев забрал два ближних ящика',
      outcome: {
        id: 'near-boxes',
        label: 'Два сухих ящика · у Льва',
        location: 'selected',
      },
    },
  ]),
  'chapter-03-05': gardenEpisode('chapter-03-05', [
    {
      suffix: 'my',
      title: 'Твоя сумка',
      answer: 'my bag',
      guided: true,
      speaker: 'tik',
      recipient: 'lumi',
      objects: [tikBag, lumiBag],
      focus: 'tik-bag',
      quest: 'Подпиши сумку Тика от его лица.',
      rule: belongingsRule,
      wrong: {
        'your bag':
          'Говорит Тик, а сумка принадлежит ему. Your относилось бы к сумке Люми.',
      },
      task: [
        [
          'tik',
          'Вот мы и на аллее. Положу сумку рядом с твоей. Моя та, которая со швом на кармане.',
        ],
        ['lumi', 'Я думал, ты пришил карман наизнанку.'],
        [
          'tik',
          'Зато на ощупь теперь ни с чем не спутаешь. Bag — сумка. Когда я говорю о своей, это my bag. My означает «мой» или «моя» в речи владельца.',
        ],
      ],
      success: [
        ['tik', 'Моя сумка подписана от моего лица. Теперь ответь мне сам.'],
      ],
    },
    {
      suffix: 'your',
      title: 'Та же сумка',
      answer: 'your bag',
      speaker: 'lumi',
      recipient: 'tik',
      objects: [tikBag, lumiBag],
      focus: 'tik-bag',
      quest: 'Люми обращается к Тику и указывает на сумку Тика.',
      rule: belongingsRule,
      wrong: {
        'my bag':
          'Теперь говорит Люми. My в его фразе означало бы «моя сумка», а сумка принадлежит Тику.',
      },
      task: [
        [
          'lumi',
          'Сумка та же, но теперь я говорю с Тиком. Your ставим перед вещью того, к кому обращаемся.',
        ],
      ],
      success: [['tik', 'Верно, ты обращаешься ко мне. Сумка всё ещё моя.']],
    },
    {
      suffix: 'other',
      title: 'Сумка Люми',
      answer: 'your bag',
      speaker: 'tik',
      recipient: 'lumi',
      objects: [tikBag, lumiBag],
      focus: 'lumi-bag',
      quest: 'Тик обращается к Люми и указывает на сумку Люми.',
      rule: belongingsRule,
      wrong: {
        'my bag':
          'Теперь говорит Тик. My обозначило бы его сумку со швом, а речь о сумке Люми.',
      },
      task: [
        [
          'tik',
          'А эта с гладким карманом твоя, Люми. Я покажу на неё со своей стороны.',
        ],
      ],
      success: [
        [
          'tik',
          'Держи свою сумку. А я уберу ключ с колесом в свой карман. Поднос нужен для остальных находок.',
        ],
        [
          'lumi',
          'Запомнил: ключ сейчас у Тика. Дальше разберём оставшиеся вещи на аллее.',
        ],
      ],
      result: 'Ключ с колесом теперь у Тика',
      outcome: {
        id: 'tik-bag',
        label: 'Сумка Тика · ключ с колесом в кармане',
        detail: 'seam',
      },
    },
  ]),
} as const;

export const gardenReflections = {
  'chapter-03-01': {
    title: 'Откуда мы знаем, что ключ мокрый?',
    correct: 'garden-state',
    choices: [
      {
        id: 'garden-state',
        label: 'На ключе видны капли',
        feedback:
          'Верно. Wet описывает то, что видно на подносе. Тик вытер ключ уже после сообщения.',
      },
      {
        id: 'garden-state-dry',
        label: 'Ключ уже вытерли',
        feedback:
          'Тик вытер ключ после сообщения. В момент ответа на ключе ещё были капли.',
      },
    ],
  },
  'chapter-03-02': {
    title: 'От чего здесь зависит выбор a или an?',
    correct: 'garden-next-sound',
    choices: [
      {
        id: 'garden-next-sound',
        label: 'Форма зависит от первого звука old или new',
        feedback:
          'Верно. В an old tag и a new tag после артикля идут разные звуки, хотя tag в обеих фразах один и тот же.',
      },
      {
        id: 'garden-noun-sound',
        label: 'Нужно всегда смотреть на звук в начале tag',
        feedback:
          'Между артиклем и tag стоит прилагательное. Выбираем форму по его первому звуку.',
      },
    ],
  },
  'chapter-03-03': {
    title: 'Почему теперь подходит this?',
    correct: 'garden-speaker-position',
    choices: [
      {
        id: 'garden-speaker-position',
        label: 'Люми подошёл к зонту',
        feedback:
          'Верно. Тот же зонт стал ближе к говорящему, поэтому теперь подходит this.',
      },
      {
        id: 'garden-umbrella-owner',
        label: 'У зонта поменялся владелец',
        feedback:
          'Сана узнала свой зонт. This и that здесь различают расстояние от говорящего.',
      },
    ],
  },
  'chapter-03-04': {
    title: 'Что меняется, когда ящиков несколько?',
    correct: 'garden-plural-adjective',
    choices: [
      {
        id: 'garden-plural-adjective',
        label: 'Dry остаётся прежним, box меняется на boxes',
        feedback:
          'Верно. Прилагательное dry не получает окончания множественного числа.',
      },
      {
        id: 'garden-plural-both',
        label: 'Окончание нужно и у dry, и у box',
        feedback:
          'Множественное число видно по boxes. Форма dry у одного ящика и у группы одинаковая.',
      },
    ],
  },
  'chapter-03-05': {
    title: 'Кого обозначают my и your?',
    correct: 'garden-my-author',
    choices: [
      {
        id: 'garden-my-author',
        label: 'My относится к автору, your — к его собеседнику',
        feedback:
          'Верно. Тик может назвать ту же сумку my bag, а Люми — your bag, когда отвечает Тику.',
      },
      {
        id: 'garden-my-hero',
        label: 'My всегда обозначает вещи Люми',
        feedback:
          'My указывает на того, кто говорит. Когда говорит Тик, my bag означает сумку Тика.',
      },
    ],
  },
} as const;
