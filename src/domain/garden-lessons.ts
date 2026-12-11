import type { GardenPart } from './garden-chapter';

const bagSana = {
  id: 'sana-bag',
  noun: 'bag',
  label: 'Сумка Саны · в руке Льва',
};
const bagLev = { id: 'lev-bag', noun: 'bag', label: 'Сумка Льва · на скамье' };
const sharedBox = {
  id: 'shared-box',
  noun: 'box',
  label: 'Общий ящик Саны и Льва',
};
const loanBox = {
  id: 'loan-box',
  noun: 'box',
  label: 'Ящик Ивы · у Саны и Льва на время',
};
const ivaBook = {
  id: 'iva-book',
  noun: 'book',
  label: 'Книга Ивы · закладка из листка',
};
const levBook = {
  id: 'lev-book',
  noun: 'book',
  label: 'Книга Льва · загнутый угол',
};
const foundKey = {
  id: 'wheel-key',
  noun: 'key',
  label: 'Ключ с колесом и насечкой',
  detail: 'wheel',
} as const;
const bookWithLumi = { ...ivaBook, label: 'Книга Ивы · сейчас у Люми' };
const bookWithSana = { ...ivaBook, label: 'Книга Ивы · сейчас у Саны' };
const oldMap = {
  id: 'old-map',
  noun: 'map',
  label: 'Старая схема · у дальней стенки',
};
const lamp = {
  id: 'signal-lamp',
  noun: 'lamp',
  label: 'Сигнальная лампа · у главного знака',
};
const note = {
  id: 'iva-note',
  noun: 'note',
  label: 'Записка Ивы для мельника',
};

const thirdOwner =
  'His и her ставим перед названием вещи. His bag — сумка того, о ком говорим he (он), her bag — той, о ком говорим she (она). Если вещь одолжили, подпись о принадлежности по-прежнему указывает на владельца.';
const groupOwner =
  'Our box — наш ящик. Автор входит в группу владельцев. Their box — их ящик. Автор говорит о другой группе. Your box может означать «твой ящик» или «ваш ящик», когда обращаемся к нескольким людям.';
const nameOwner =
  'Чтобы назвать владельца по имени, добавляем к имени ’s: Iva’s book — книга Ивы. В Iva’s ready («Ива готова») те же знаки сокращают is. Смысл виден из всей фразы.';
const whoseRule =
  'Whose означает «чей, чья, чьё, чьи» и задаёт вопрос о владельце. Whose book is this? — Чья это книга? В таком вопросе сначала идёт whose с названием предмета, потом is this.';
const standAlone =
  'Притяжательные местоимения mine, yours, his, hers, ours, theirs заменяют сочетание с названием вещи. My book — моя книга. This book is mine — эта книга моя. His совпадает по форме: his book и This book is his. После mine или hers название вещи не ставим.';
const itsRule =
  'Its ставим перед названием части или вещи: its wheel — её колесо (колесо тележки). It’s — короткая форма it is: It’s wet — оно мокрое. Апостроф показывает сокращение.';
const haveRule =
  'Have в этих сообщениях значит «у кого-то есть». I have your book — у меня твоя книга. С I, you, we и they ставим have. Сообщение описывает, у кого вещь сейчас, даже если её одолжили.';
const hasRule =
  'С he, she, it и именем одного героя ставим has. Sana has the book — книга у Саны. С we и they остаётся have. Have/has сообщает о наличии, а be связывает предмет с описанием: The book is wet — книга мокрая.';
const mapRule =
  'Map — карта или схема. Издалека можно сказать that map или that old map — та (старая) схема. Показывая Тику старую схему, Люми может сказать this old map — вот эта старая схема. Если оба уже знают, какая схема старая, достаточно the old map.';
const signRule =
  'Go left — иди налево, Go right — иди направо. Это короткие команды. Как только указатель прочитает слова в рамке, откроется нужный проход. Пока направление убрано, обе калитки закрыты.';
const sharedRule =
  'Open — открой. Open the gate — открой калитку, Open the box — открой ящик. В общем пазу одну табличку читают обе команды. Когда слово убрано, устройства возвращаются в исходное положение.';

export const alleyLessons = {
  'chapter-03-06': [
    {
      suffix: 'her',
      title: 'Пока подержи',
      answer: 'her bag',
      guided: true,
      speaker: 'lumi',
      recipient: 'iva',
      objects: [bagSana, bagLev],
      focus: bagSana.id,
      quest: 'Подпиши сумку, которую Сана дала Льву подержать.',
      rule: thirdOwner,
      wrong: {
        'his bag':
          'Лев держит сумку по просьбе Саны. His bag означало бы, что сумка его.',
      },
      task: [
        ['iva', 'Лев, ту сумку, что у тебя, в список записывать?'],
        ['lev', 'Сана попросила подержать. Я свою оставил на скамье.'],
        ['sana', 'Остался один оборот. Потом освобожу тебе руку.'],
        [
          'lumi',
          'Сана — she, «она». Если я говорю Иве о сумке Саны, скажу her bag — её сумка. Для сумки Льва было бы his bag — его сумка.',
        ],
      ],
      success: [['iva', 'Поняла. В списке владельцем будет Сана.']],
    },
    {
      suffix: 'his',
      title: 'Сумка на скамье',
      answer: 'his bag',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [bagSana, bagLev],
      focus: bagLev.id,
      quest: 'Подпиши от лица Люми сумку, которую Лев оставил на скамье.',
      rule: thirdOwner,
      wrong: { 'her bag': 'Her bag — её сумка. На скамье стоит сумка Льва.' },
      task: [
        [
          'iva',
          'А ту, что на скамье, тоже отметь. Тогда я их в списке не перепутаю.',
        ],
      ],
      success: [
        [
          'sana',
          'Готово. Лев, спасибо, я заберу свою. Первый фонарь можно зажигать.',
        ],
      ],
      outcome: {
        id: bagSana.id,
        label: 'Сумка Саны · вернулась к Сане',
        location: 'selected',
      },
      result: 'Сана забрала сумку и зажгла первый фонарь',
    },
  ],
  'chapter-03-07': [
    {
      suffix: 'our',
      title: 'Общий ящик',
      answer: 'our box',
      guided: true,
      speaker: 'sana',
      recipient: 'tik',
      objects: [sharedBox, loanBox],
      focus: sharedBox.id,
      quest: 'Подпиши общий ящик от лица Саны, которая говорит и за Льва.',
      rule: groupOwner,
      wrong: {
        'their box':
          'Сана сама входит в пару владельцев, поэтому говорит «наш».',
      },
      task: [
        [
          'sana',
          'Этот ящик наш со Львом. Запасной дала Ива, его вернём без наклейки.',
        ],
        [
          'sana',
          'Я говорю за нас двоих: our box — наш ящик. Если Люми расскажет о нас снаружи этой пары, скажет their box — их ящик.',
        ],
      ],
      success: [
        [
          'tik',
          'Поставил отметку возле общего ящика. Запасной у меня на другом листке.',
        ],
      ],
    },
    {
      suffix: 'their',
      title: 'Запись для Ивы',
      answer: 'their box',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [sharedBox, loanBox],
      focus: sharedBox.id,
      quest: 'Люми подписывает для Ивы ящик Саны и Льва.',
      rule: groupOwner,
      wrong: {
        'our box':
          'Our включило бы Люми в группу владельцев. Он говорит о ящике Саны и Льва.',
      },
      task: [
        [
          'lumi',
          'Ива, покажу, какой ящик Сана и Лев оставляют у своего знака.',
        ],
      ],
      success: [
        [
          'iva',
          'Теперь вижу. А тот, что я им одолжила, ещё пригодится у калитки.',
        ],
      ],
    },
    {
      suffix: 'your-tags',
      title: 'Бирки для двоих',
      answer: 'your tags',
      speaker: 'sana',
      recipient: 'lumi',
      audience: 'Люми и Тик',
      objects: [
        {
          id: 'travel-tags',
          noun: 'tag',
          count: 2,
          label: 'Бирки из общего набора Люми и Тика',
        },
      ],
      focus: 'travel-tags',
      quest:
        'Сана обращается к Люми и Тику и подписывает их общий запас бирок.',
      rule: groupOwner,
      wrong: {
        'their tags':
          'Сана говорит прямо с владельцами. Their пригодилось бы в разговоре о них с кем-то ещё.',
      },
      task: [
        [
          'sana',
          'Люми, Тик, вижу, вы достали бирки из своего набора. К вам двоим я тоже обращаюсь через your.',
        ],
      ],
      success: [
        ['sana', 'Возьму одну, спасибо. Лев, поставь наш ящик у указателя.'],
      ],
    },
  ],
  'chapter-03-08': [
    {
      suffix: 'iva-book',
      title: 'Книга Ивы',
      answer: 'Iva’s book',
      guided: true,
      speaker: 'lumi',
      recipient: 'tik',
      objects: [ivaBook, levBook],
      focus: ivaBook.id,
      quest: 'Подпиши книгу полным именем её владельца.',
      rule: nameOwner,
      wrong: {
        'Lev’s book':
          'Лев принёс обе книги. Закладка из листка отмечает книгу Ивы.',
      },
      task: [
        [
          'lev',
          'Ива дала мне свою книгу для осмотра тропы. Я отметил листком место, где мост оборвался. Вот и моя книга рядом.',
        ],
        [
          'iva',
          'Чтобы указать владельца по имени, добавь ’s. Книга Ивы — Iva’s book. Слово book значит «книга».',
        ],
      ],
      success: [['tik', 'Книгу с листком подписал. Ива, она твоя.']],
      outcome: {
        id: ivaBook.id,
        label: 'Книга с листком · вернулась к Иве',
        location: 'selected',
      },
    },
    {
      suffix: 'ready',
      title: 'Ива готова идти',
      answer: 'Iva’s ready',
      speaker: 'tik',
      recipient: 'lumi',
      objects: [{ ...ivaBook, label: 'Книга с листком · у Ивы' }],
      quest: 'Тик сообщает, что Ива готова. Используй короткую форму с именем.',
      rule: nameOwner,
      wrong: {
        'Iva’s book':
          'Эта подпись говорит, чья книга. Тик хочет сказать, что Ива готова.',
      },
      task: [
        [
          'iva',
          'Книгу забрала. Я готова идти к ручью. Огонь на главном знаке я погасила из-за моста.',
        ],
        [
          'tik',
          'Ива готова — Iva is ready. Можно сказать короче и сократить is.',
        ],
      ],
      success: [
        ['lumi', 'Тогда посмотрим на мост снизу. Осталась одна подпись.'],
      ],
    },
    {
      suffix: 'lev-book',
      title: 'Книга с загнутым углом',
      answer: 'Lev’s book',
      speaker: 'lumi',
      recipient: 'tik',
      objects: [ivaBook, levBook],
      focus: levBook.id,
      quest: 'Подпиши вторую книгу именем владельца.',
      rule: nameOwner,
      wrong: {
        'Iva’s book': 'Ивина книга отмечена листком. Лев загнул угол в своей.',
      },
      task: [
        [
          'lev',
          'А в своей я загнул угол. Там записано, какой знак всё время расшатывается.',
        ],
      ],
      success: [['tik', 'Обе книги в списке. Под скамьёй ещё чей-то зонт.']],
    },
  ],
  'chapter-03-09': [
    {
      suffix: 'whose-book',
      title: 'Кому отдать зонт',
      answer: 'Whose book is this',
      guided: true,
      question: true,
      speaker: 'iva',
      recipient: 'lev',
      objects: [
        {
          id: 'closed-book',
          noun: 'book',
          label: 'Книга обложкой вверх · подпись скрыта',
        },
      ],
      focus: 'closed-book',
      quest: 'Задай от лица Ивы вопрос о владельце книги.',
      rule: whoseRule,
      wrong: {
        'What book is this':
          'Вопрос с What уточнил бы, что это за книга. Ива спрашивает, чья она.',
      },
      task: [
        [
          'iva',
          'Если подписи не видно, можно спросить о владельце. Whose book is this? — «Чья это книга?» Whose значит «чей» или «чья».',
        ],
      ],
      success: [
        ['lev', 'Сейчас переверну. Тут моё имя. Теперь спроси про зонт, Люми.'],
      ],
    },
    {
      suffix: 'whose-umbrella',
      title: 'Вопрос о зонте',
      answer: 'Whose umbrella is this',
      question: true,
      speaker: 'lumi',
      recipient: 'sana',
      audience: 'Сана и Лев',
      objects: [
        {
          id: 'bench-spare-umbrella',
          noun: 'umbrella',
          label: 'Сухой зонт из-под скамьи · владелец неизвестен',
        },
      ],
      focus: 'bench-spare-umbrella',
      quest: 'Спроси Сану и Льва, кому принадлежит зонт, который ты держишь.',
      rule: whoseRule,
      wrong: {
        'What umbrella is this':
          'Люми уже видит, что у него за предмет. Ему нужно узнать, чей зонт.',
      },
      task: [
        [
          'lumi',
          'Сана, Лев, под скамьёй остался сухой зонт. Сейчас спрошу, кому его отдать.',
        ],
      ],
      success: [
        [
          'lev',
          'Мой. На чехле мой стежок. Спасибо, вспомнил о нём только сейчас.',
        ],
        [
          'sana',
          'К ручью выйдем через сигнальную развилку. Возьми с собой огонь для Льва.',
        ],
      ],
      outcome: {
        id: 'bench-spare-umbrella',
        label: 'Зонт со стежком · у Льва',
        location: 'selected',
        detail: 'seam',
      },
      result: 'Лев забрал свой зонт',
    },
    {
      suffix: 'waymark',
      title: 'Указатель на развилке',
      answer: 'Go right',
      speaker: 'lumi',
      recipient: 'sana',
      objects: [],
      quest: 'Забери фонарь слева и выйди к ручью через правую калитку.',
      rule: signRule,
      task: [
        [
          'sana',
          'Go left значит «иди налево», Go right — «иди направо». Поставь направление после Go. Указатель сам откроет калитку.',
        ],
        [
          'sana',
          'Сходи налево за фонарём. Потом вернись к рамке и поставь другое направление. С фонарём выходи направо, к ручью.',
        ],
      ],
      hint: 'Толкни left вверх. Забери фонарь. Вернувшись к рамке, вытяни left вниз захватом и подвинь right в освободившийся паз. Затем шагни за правую калитку.',
      success: [
        ['sana', 'Фонарь у Льва. Две вспышки сообщат Иве, что мы прошли.'],
      ],
      result: 'Люми принёс фонарь к спуску',
      live: 'waymark',
    },
  ],
} as const satisfies Record<string, readonly GardenPart[]>;

const booksAtRail = [ivaBook, levBook];
const boxesAtRail = [sharedBox, loanBox];
const wheel = {
  id: 'cart-wheel',
  noun: 'wheel',
  label: 'Мокрое колесо садовой тележки',
};
const shedKey = {
  id: 'shed-key',
  noun: 'key',
  label: 'Ключ подсобки Садов · клеймо с колесом',
  detail: 'wheel',
} as const;
const keyWithTik = { ...foundKey, label: 'Ключ Ивы · сейчас в руке Тика' };
const twoBoxes = {
  id: 'gate-boxes',
  noun: 'box',
  count: 2,
  label: 'Два ящика у Саны и Льва · один взят у Ивы',
} as const;

export const terraceLessons = {
  'chapter-03-10': [
    {
      suffix: 'mine',
      title: 'Чья книга осталась у перил?',
      answer: 'This book is mine',
      guided: true,
      speaker: 'lev',
      recipient: 'iva',
      objects: booksAtRail,
      focus: levBook.id,
      quest: 'Закончи сообщение Льва о его книге формой без существительного.',
      rule: standAlone,
      wrong: {
        'This book is yours':
          'Лев держит свою книгу. Yours означало бы, что книга у перил принадлежит Иве.',
      },
      task: [
        [
          'lev',
          'Моя та, где загнут угол. My book — моя книга. Если я уже назвал книгу, могу сказать This book is mine — эта книга моя. Mine заменяет my book.',
        ],
        [
          'iva',
          'А если скажешь про мою книгу «эта книга твоя», в конце будет yours. Так можно сказать, уже назвав предмет.',
        ],
      ],
      success: [['lev', 'Свою оставлю себе. Ива, подаю твою.']],
    },
    {
      suffix: 'yours',
      title: 'Книга для Ивы',
      answer: 'This book is yours',
      speaker: 'lev',
      recipient: 'iva',
      objects: booksAtRail,
      focus: ivaBook.id,
      quest: 'От лица Льва скажи Иве, что книга с закладкой принадлежит ей.',
      rule: standAlone,
      wrong: {
        'This book is mine':
          'Mine означало бы, что книга Льва. Сейчас он протягивает Иве её книгу.',
      },
      task: [['lev', 'Вот та, с листком. Ива, сейчас скажу, что она твоя.']],
      success: [
        ['iva', 'Да, моя. Передай Люми, пожалуйста, мне понадобятся обе руки.'],
      ],
    },
    {
      suffix: 'his',
      title: 'Книга Льва',
      answer: 'This book is his',
      speaker: 'lumi',
      recipient: 'tik',
      objects: booksAtRail,
      focus: levBook.id,
      quest: 'От лица Люми скажи Тику, что показанная книга принадлежит Льву.',
      rule: standAlone,
      wrong: {
        'This book is hers':
          'Hers указало бы на Иву. Загнутый угол отличает книгу Льва.',
      },
      task: [
        [
          'lumi',
          'His не меняется: his book — его книга, This book is his — эта книга его. Для её книги без следующего существительного будет hers.',
        ],
      ],
      success: [['tik', 'Книга с загнутым уголком — Льва. Отметил.']],
    },
    {
      suffix: 'hers',
      title: 'Книга с листком',
      answer: 'This book is hers',
      speaker: 'lumi',
      recipient: 'tik',
      objects: booksAtRail,
      focus: ivaBook.id,
      quest:
        'Ответь Тику о книге с листком. Используй самостоятельную форму о владелице.',
      rule: standAlone,
      wrong: {
        'This book is his':
          'His указало бы на Льва. Эта книга с закладкой принадлежит Иве.',
      },
      task: [
        [
          'tik',
          'А с листком? Ива попросила тебя понести её книгу. Запишу владельца перед выдачей.',
        ],
      ],
      success: [['lumi', 'Я возьму её до калитки.']],
      outcome: {
        id: ivaBook.id,
        label: bookWithLumi.label,
        location: 'selected',
      },
    },
    {
      suffix: 'ours',
      title: 'Ящик у отвёрток',
      answer: 'This box is ours',
      guided: true,
      speaker: 'sana',
      recipient: 'lumi',
      objects: boxesAtRail,
      focus: sharedBox.id,
      quest: 'Закончи сообщение Саны о её общем ящике со Львом.',
      rule: standAlone,
      wrong: {
        'This box is theirs':
          'Сана сама одна из владельцев, поэтому для неё ящик наш.',
      },
      task: [
        [
          'sana',
          'На этом ящике наша общая бирка. Our box — наш ящик. Если я уже назвала ящик, скажу This box is ours. А если Люми ответит про нас двоих, в конце будет theirs — их.',
        ],
      ],
      success: [['sana', 'Лев, вот общий. Его можно оставить возле отвёрток.']],
    },
    {
      suffix: 'theirs',
      title: 'Ящик Саны и Льва',
      answer: 'This box is theirs',
      speaker: 'lumi',
      recipient: 'iva',
      objects: boxesAtRail,
      focus: sharedBox.id,
      quest: 'Скажи Иве, что ящик у отвёрток принадлежит Сане и Льву.',
      rule: standAlone,
      wrong: {
        'This box is ours':
          'Люми говорит о Сане и Льве. Сам Люми в эту пару не входит.',
      },
      task: [
        ['iva', 'Люми, помоги Тику закончить список. Чей ящик с общей биркой?'],
      ],
      success: [['lev', 'Уберу его с прохода. Ива, Люми уже взял твою книгу.']],
      outcome: {
        id: sharedBox.id,
        label: 'Общий ящик Саны и Льва · у отвёрток',
        location: 'selected',
      },
    },
  ],
  'chapter-03-11': [
    {
      suffix: 'its',
      title: 'Два колеса',
      answer: 'its wheel',
      guided: true,
      speaker: 'iva',
      recipient: 'lumi',
      objects: [wheel],
      focus: wheel.id,
      quest: 'Подпиши колесо как часть тележки.',
      rule: itsRule,
      wrong: {
        "It's wet":
          'Это полное сообщение о состоянии. Ива хочет подписать часть тележки.',
      },
      task: [
        [
          'lev',
          'Подтяну колесо и открою подсобку. В ней лежат детали для указателя.',
        ],
        [
          'iva',
          'Wheel — колесо. О колесе тележки можно сказать its wheel — её колесо. Its ставим перед названием части или вещи.',
        ],
        [
          'lumi',
          'С апострофом it’s значит it is. It’s wet — оно мокрое. Это уже сообщение о состоянии.',
        ],
      ],
      success: [['iva', 'Теперь опиши само колесо. Видишь воду на ободе?']],
    },
    {
      suffix: 'its-wet',
      title: 'Вода на ободе',
      answer: "It's wet",
      speaker: 'lumi',
      recipient: 'iva',
      objects: [{ ...wheel, detail: 'drops' }],
      focus: wheel.id,
      quest: 'Сообщи, что колесо мокрое. Используй сокращение с it.',
      rule: itsRule,
      wrong: {
        'its wheel':
          'Это подпись «её колесо». Здесь нужно сообщить, в каком оно состоянии.',
      },
      mistakes: [
        {
          words: ['its', 'wet'],
          reason: 'agreement',
          feedback:
            'Its указывает на принадлежность. Для «оно мокрое» нужно it is, а в сокращении — it’s.',
        },
      ],
      task: [
        [
          'lumi',
          'Скажу коротко про воду на колесе. Тик, подойди потом к подсобке, там знакомая метка.',
        ],
      ],
      success: [
        [
          'lumi',
          'Колесо тележки мокрое. А смотри, на ключе у Льва тоже есть колесо, только выбитое.',
        ],
      ],
    },
    {
      suffix: 'stamp',
      title: 'Клеймо мастерской',
      answer: 'this key',
      speaker: 'lumi',
      recipient: 'tik',
      objects: [
        shedKey,
        { ...foundKey, label: 'Найденный ключ · у Тика в сумке' },
      ],
      focus: shedKey.id,
      quest: 'Укажи Тику на ключ от подсобки в руке Люми.',
      rule: 'This key — этот ключ рядом с говорящим. That key — тот ключ дальше от него.',
      wrong: {
        'that key':
          'Ключ подсобки Люми держит в руке. That указало бы на ключ дальше от него, у Тика.',
      },
      task: [
        [
          'lumi',
          'Тик, подойди, пожалуйста. На ключе, который Лев дал мне посмотреть, такое же колесо, как на твоей находке.',
        ],
        [
          'lev',
          'Мельник делает ключи на заказ и ставит колесо на каждый. Этот ключ открывает нашу садовую подсобку.',
        ],
      ],
      success: [
        [
          'tik',
          'Колесо подсказывает, где сделали ключ. А чей найденный ключ, ещё надо выяснить.',
        ],
      ],
    },
  ],
  'chapter-03-12': [
    {
      suffix: 'i-have',
      title: 'Книга у меня',
      answer: 'I have your book',
      guided: true,
      speaker: 'lumi',
      recipient: 'iva',
      objects: [bookWithLumi],
      focus: ivaBook.id,
      quest: 'От лица Люми сообщи Иве, что её книга у него.',
      rule: haveRule,
      wrong: {
        'I have my book':
          'Книга у Люми, но принадлежит Иве. В обращении к Иве Люми говорит о её книге.',
      },
      task: [
        [
          'iva',
          'Люми, открой страницу с листком. У меня руки заняты, я держу фонарь.',
        ],
        [
          'lumi',
          'I have your book — у меня твоя книга. Have помогает сказать, у кого вещь сейчас. По слову your слышно, что книга твоя.',
        ],
      ],
      success: [['iva', 'Спасибо. Я сейчас отвечу тебе про ту же книгу.']],
    },
    {
      suffix: 'you-have',
      title: 'Книга у тебя',
      answer: 'You have my book',
      speaker: 'iva',
      recipient: 'lumi',
      objects: [bookWithLumi],
      focus: ivaBook.id,
      quest: 'От лица Ивы скажи Люми, что у него её книга.',
      rule: haveRule,
      wrong: {
        'You have your book':
          'Your означало бы, что у Люми его собственная книга. Ива одолжила ему свою.',
      },
      task: [
        [
          'iva',
          'Ты держишь книгу, которую я дала. Сейчас я говорю с тобой, Люми.',
        ],
      ],
      success: [
        [
          'tik',
          'Книга Ивы, сейчас у Люми. В списке есть место для обоих фактов.',
        ],
      ],
    },
    {
      suffix: 'we-have',
      title: 'Два ящика у нас',
      answer: 'We have two boxes',
      speaker: 'lev',
      recipient: 'lumi',
      objects: [twoBoxes],
      focus: twoBoxes.id,
      quest: 'Сообщи Люми от лица Льва и Саны, сколько ящиков у них сейчас.',
      rule: haveRule,
      wrong: {
        'They have two boxes':
          'Лев говорит за себя и Сану, поэтому включает себя в группу.',
      },
      task: [
        [
          'lev',
          'Сана принесла запасной ящик Ивы. Наш тоже у нас. Я отвечу за двоих. С we и they будет та же форма have.',
        ],
      ],
      success: [
        ['lev', 'Можем отнести оба к калитке. Сейчас в них крепления.'],
      ],
    },
    {
      suffix: 'they-have',
      title: 'Два ящика у них',
      answer: 'They have two boxes',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [twoBoxes],
      focus: twoBoxes.id,
      quest: 'Скажи Иве, сколько ящиков сейчас у Саны и Льва.',
      rule: haveRule,
      wrong: {
        'We have two boxes':
          'We включило бы Люми в группу. О ящиках Саны и Льва он говорит со стороны.',
      },
      task: [
        [
          'iva',
          'Сколько ящиков Сана и Лев несут к калитке? Я пока посмотрю запись в книге.',
        ],
      ],
      success: [
        [
          'iva',
          'Вот запись о шкафе. Ремешок его ключа порвался. Я узнаю ключ по насечке поперёк ушка.',
        ],
        [
          'lumi',
          'На ключе подсобки есть такое же колесо, как на нашей находке. Тик, достанешь её?',
        ],
      ],
    },
  ],
  'chapter-03-13': [
    {
      suffix: 'sana-has',
      title: 'Ключ в кармане',
      answer: 'Sana has the book',
      guided: true,
      speaker: 'tik',
      recipient: 'iva',
      objects: [bookWithSana, keyWithTik],
      focus: ivaBook.id,
      quest: 'От лица Тика сообщи Иве по имени, у кого сейчас книга.',
      rule: hasRule,
      mistakes: [
        {
          words: ['Sana', 'have', 'the', 'book'],
          reason: 'agreement',
          feedback:
            'Sana — имя одного человека. В этом сообщении нужна форма has.',
        },
      ],
      task: [
        [
          'iva',
          'Тик, на ключе именно моя насечка. Пока отдам фонарь, пусть ключ побудет у тебя. Люми, передай мою книгу Сане.',
        ],
        [
          'tik',
          'Книга уже у Саны. Sana has the book — у Саны книга. С именем одного героя и с he, she, it используем has.',
        ],
      ],
      success: [['iva', 'Хорошо, значит, книга у Саны.']],
    },
    {
      suffix: 'she-has',
      title: 'Книга у неё',
      answer: 'She has the book',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [bookWithSana, keyWithTik],
      focus: ivaBook.id,
      quest: 'Скажи Иве о Сане, заменив имя местоимением.',
      rule: hasRule,
      mistakes: [
        {
          words: ['She', 'have', 'the', 'book'],
          reason: 'agreement',
          feedback: 'С she нужна та же форма has, что и с именем Саны.',
        },
      ],
      task: [
        [
          'iva',
          'Люми, мы о Сане. Скажи ещё раз, что книга у неё. Имя можно заменить.',
        ],
      ],
      success: [['lumi', 'Сана подержит книгу, пока мы откроем шкаф.']],
    },
    {
      suffix: 'tik-has',
      title: 'У кого ключ Ивы',
      answer: 'Tik has your key',
      alternatives: ['He has your key'],
      speaker: 'lumi',
      recipient: 'iva',
      objects: [keyWithTik, bookWithSana],
      focus: foundKey.id,
      quest: 'Сообщи Иве, что её ключ сейчас у Тика.',
      rule: hasRule,
      wrong: {
        'Tik has my key':
          'My в словах Люми означало бы, что ключ его. Ива узнала свою насечку.',
      },
      mistakes: [
        {
          words: ['Tik', 'have', 'your', 'key'],
          reason: 'agreement',
          feedback: 'Tik — имя одного героя. С ним ставим has.',
        },
      ],
      task: [
        [
          'tik',
          'Ива, ключ пока у меня. Люми, передашь ей, когда она поставит фонарь?',
        ],
      ],
      success: [
        [
          'iva',
          'Руки уже свободны. Спасибо, Люми. Этим ключом я открою шкаф у главного знака.',
        ],
      ],
      outcome: {
        id: foundKey.id,
        label: 'Ключ с насечкой · возвращён Иве',
        location: 'selected',
        detail: 'wheel',
      },
      result: 'Люми передал найденный ключ Иве',
    },
  ],
} as const satisfies Record<string, readonly GardenPart[]>;

const plans = [
  { id: 'new-map', noun: 'map', label: 'Новая схема моста · рядом с Люми' },
  oldMap,
];
const mapWithPair = { ...oldMap, label: 'Старая схема · в руках Люми и Тика' };
const lampReady = {
  ...lamp,
  label: 'Сигнальная лампа · закреплена и проверена',
};
const noteInBag = { ...note, label: 'Записка Ивы для мельника · в сумке Люми' };
const noteRule =
  'Note — короткая записка. Люми говорит Иве I have your note — у меня твоя записка. От лица Ивы те же роли передаёт You have my note — у тебя моя записка.';

export const gateLessons = {
  'chapter-03-14': [
    {
      suffix: 'map',
      title: 'Шкаф под указателем',
      answer: 'the old map',
      alternatives: ['that map', 'that old map', 'this old map'],
      speaker: 'lumi',
      recipient: 'tik',
      objects: plans,
      focus: oldMap.id,
      quest:
        'Попроси Тика подать старую схему. Укажи на неё или уточни, какая из схем нужна.',
      rule: mapRule,
      wrong: {
        'this map':
          'Если сказать только this map, Тик может подать новую схему у Люми. Уточни, что нужна старая, или укажи на дальнюю через that.',
        'the new map':
          'Схема с мостом новая. Ива ищет ту, где отмечен старый обход.',
      },
      task: [
        [
          'iva',
          'Ключ подошёл. На полке две схемы. По-английски карта или схема — map.',
        ],
        [
          'lumi',
          'Рядом со мной новая схема моста. А дальше, под крышкой, лежит старая, со значком мельницы.',
        ],
        [
          'iva',
          'Покажи Тику старую схему и попроси подать её. Её можно узнать по месту или по тому, что она старая.',
        ],
      ],
      success: [
        ['tik', 'Держи. Под схемой короткая деревянная стрелка.'],
        [
          'iva',
          'Вторая стрелка. Смотри, на схеме показано, как поставить её в нижнее гнездо.',
        ],
      ],
      outcome: {
        id: oldMap.id,
        label: 'Старая схема обхода · разложена у Ивы',
        location: 'selected',
      },
      result: 'Найдены схема обхода и вторая стрелка',
    },
  ],
  'chapter-03-15': [
    {
      suffix: 'arrows',
      title: 'Ответ с того берега',
      answer: 'It has two arrows',
      speaker: 'lumi',
      recipient: 'tik',
      objects: [
        {
          id: 'sign-plan',
          noun: 'waymark',
          label: 'Главный указатель · установлены две стрелки',
        },
      ],
      focus: 'sign-plan',
      quest: 'Скажи Тику, сколько стрелок теперь у главного указателя.',
      rule: hasRule,
      wrong: {
        'It has one arrow':
          'Одна стрелка была раньше. Ива добавила вторую, короткую.',
      },
      mistakes: [
        {
          words: ['It', 'have', 'two', 'arrows'],
          reason: 'agreement',
          feedback: 'Когда it указывает на один предмет, используем has.',
        },
      ],
      task: [
        ['iva', 'Вторая стрелка на месте. Arrow — стрелка, arrows — стрелки.'],
        [
          'lumi',
          'Указатель на аллее ловил соседний свет. Отсюда видна мельница. Может, и нас там увидят?',
        ],
      ],
      success: [
        [
          'iva',
          'Попробуем. Если мельник ответит двумя вспышками, с той стороны тропа свободна.',
        ],
      ],
    },
    {
      suffix: 'lamp-question',
      title: 'Лампа готова?',
      answer: 'Is the lamp ready',
      question: true,
      speaker: 'lumi',
      recipient: 'iva',
      objects: [lamp],
      focus: lamp.id,
      quest: 'Спроси Иву, готова ли сигнальная лампа.',
      rule: 'Lamp — лампа. В утверждении The lamp is ready форма is стоит после подлежащего the lamp. В вопросе Is the lamp ready? ставим is перед ним.',
      wrong: {
        'Is the lamp wet':
          'Так спрашивают, мокрая ли лампа. Люми нужно узнать, готова ли она к сигналу.',
      },
      task: [
        [
          'iva',
          'Lamp — лампа. Ты уже умеешь задавать вопрос с is. Спроси меня про готовность лампы, пока я проверяю крепление.',
        ],
      ],
      success: [
        ['iva', 'No, it isn’t. Один зажим пока болтается.'],
        ['tik', 'Подал зажим. Теперь можно закрепить.'],
        ['iva', 'Вот так. The lamp is ready. Лампа готова.'],
      ],
      outcome: { id: lamp.id, label: lampReady.label },
      result: 'Ива закрепила и проверила лампу',
    },
    {
      suffix: 'we-map',
      title: 'Схема у нас',
      answer: 'We have the map',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [mapWithPair, lampReady],
      focus: oldMap.id,
      quest: 'От лица Люми и Тика сообщи Иве, что схема у них.',
      rule: haveRule,
      wrong: {
        'They have the map':
          'Люми сам держит один край схемы и говорит вместе с Тиком.',
      },
      task: [
        [
          'lumi',
          'Тик, держи второй край. Скажем Иве, что схема у нас и мы можем сверить направление.',
        ],
      ],
      success: [
        [
          'tik',
          'Стрелка смотрит туда, где на схеме мельница. Осталось достать отражатель и подать свет.',
        ],
      ],
    },
    {
      suffix: 'shutters',
      title: 'Сигнальный пост',
      answer: 'Open',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [],
      quest:
        'Поставь Open так, чтобы открылись служебная калитка и ящик с отражателем.',
      rule: sharedRule,
      task: [
        [
          'iva',
          'Open значит «открой». Open the gate — открой служебную калитку к лампе. Open the box — открой ящик с отражателем.',
        ],
        [
          'iva',
          'Оба устройства читают одну табличку из общего паза. Подойди к отражателю, когда калитка и ящик открыты.',
        ],
      ],
      hint: 'Переставь Open в средний паз. Откроются оба устройства. Через служебную калитку дойди до отражателя у лампы.',
      success: [
        ['iva', 'Отражатель на месте. Посылаю свет.'],
        ['tik', 'Одна… Вторая! Мельник ответил двумя вспышками.'],
        ['iva', 'Тропа свободна. Открываю восточную калитку.'],
      ],
      result:
        'Мельник подтвердил путь двумя вспышками. Восточная калитка открыта',
      live: 'shared-open',
    },
  ],
  'chapter-03-16': [
    {
      suffix: 'note',
      title: 'Передай ответ',
      answer: 'I have your note',
      speaker: 'lumi',
      recipient: 'iva',
      objects: [note],
      focus: note.id,
      quest: 'Скажи Иве, что её записка теперь у Люми.',
      rule: noteRule,
      wrong: {
        'I have my note':
          'Люми несёт записку, которую написала Ива. В разговоре с ней она «твоя».',
      },
      task: [
        [
          'lumi',
          'На рамке второй стрелки два штриха. На моей дорожной бирке такие же.',
        ],
        [
          'iva',
          'Я видела похожие на старых огнях. Если выяснишь, для чего они, расскажи. А это записка мельнику. Я прошу доски для моста.',
        ],
        ['lumi', 'Передам и попрошу его мигнуть тебе, когда дойдём.'],
        ['iva', 'Note — короткая записка. Я кладу свою в твою дорожную сумку.'],
      ],
      success: [
        [
          'tik',
          'Записка Ивы, у Люми, для мельника. Теперь всё в одной строке.',
        ],
      ],
      outcome: { id: note.id, label: noteInBag.label, location: 'bag' },
    },
    {
      suffix: 'you-note',
      title: 'Дорога к мельнице',
      answer: 'You have my note',
      speaker: 'iva',
      recipient: 'lumi',
      objects: [noteInBag],
      focus: note.id,
      carryReference: true,
      quest: 'От лица Ивы скажи Люми, что у него её записка.',
      rule: noteRule,
      wrong: {
        'You have your note':
          'Говорит Ива. Записка принадлежит ей, хотя лежит в сумке Люми.',
      },
      task: [
        [
          'iva',
          'Письмо смотрителю всё ещё за стеклом. Моя записка в сумке. Подтвержу тебе, что она у тебя.',
        ],
      ],
      success: [
        [
          'iva',
          'Готово. Держитесь огней до самой мельницы. Я останусь у знака и увижу ваш ответ.',
        ],
        ['lumi', 'Пойдём, Тик. Видишь, огни ведут вдоль ручья.'],
      ],
      result:
        'Сады указателей пройдены. Следующая остановка — Мельница над ручьём',
    },
  ],
} as const satisfies Record<string, readonly GardenPart[]>;
