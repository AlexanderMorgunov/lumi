import { expect, it } from 'vitest';
import { allWords, roomTerms, wordbook } from './wordbook';
import { levels, type LevelDefinition } from './levels';
import { createPuzzle } from './puzzle';
import { recordedTerm } from './pronunciation';

it('covers the words on every authored board, including continuation rooms, with pronunciation', () => {
  const authored = new Set<string>();
  for (const root of Object.values(levels)) {
    for (
      let level: LevelDefinition | undefined = root;
      level;
      level = level.continuation
    )
      for (const piece of level.pieces)
        if (piece.kind === 'word') authored.add(piece.word);
  }
  expect(new Set(allWords)).toEqual(authored);
  for (const term of allWords) {
    expect(
      Boolean(recordedTerm(term)) ||
        ('audioPending' in wordbook[term] && wordbook[term].audioPending),
    ).toBe(true);
    expect(wordbook[term].translation).toBeTruthy();
    expect(wordbook[term].note).toBeTruthy();
  }
});

it('keeps the current request narrow without hiding the rest of the catalogue', () => {
  expect(roomTerms(createPuzzle('cat'))).toEqual(['cat', 'a']);
  expect(roomTerms(createPuzzle('theKey'))).toEqual(['key', 'a', 'the']);
  expect(allWords).toEqual([
    'Go',
    'He',
    "He's",
    'How',
    'I',
    "I'm",
    'Is',
    'It',
    "It's",
    'Iva’s',
    'Lev’s',
    'Lumi',
    'Marta',
    'No',
    'Open',
    'Sana',
    'She',
    "She's",
    'They',
    "They're",
    'This',
    'Tik',
    'We',
    "We're",
    'What',
    'Where',
    'Who',
    'Whose',
    'Yes',
    'You',
    "You're",
    'a',
    'am',
    'an',
    'apple',
    'apples',
    'are',
    "aren't",
    'arrow',
    'arrows',
    'at',
    'bag',
    'book',
    'books',
    'box',
    'boxes',
    'cat',
    'child',
    'children',
    'dry',
    'egg',
    'eggs',
    'eight',
    'has',
    'have',
    'her',
    'here',
    'hers',
    'his',
    'is',
    "isn't",
    'its',
    'key',
    'keys',
    'lamp',
    'lantern',
    'left',
    'map',
    'mine',
    'my',
    'new',
    'not',
    'note',
    'old',
    'one',
    'orange',
    'our',
    'ours',
    'people',
    'person',
    'ready',
    'right',
    'robot',
    'robots',
    'six',
    'station',
    'stories',
    'story',
    'tag',
    'tags',
    'that',
    'the',
    'their',
    'theirs',
    'these',
    'this',
    'those',
    'two',
    'umbrella',
    'wet',
    'wheel',
    'years',
    'your',
    'yours',
  ]);
});
