# Text filter

> Done (E11-04). Code: `apps/server/src/moderation/`.

Everything a player types can end up on the TV: their nickname in the lobby and in the games, and the texts they send through a `text` component (answers, The Pyramid's table talk). The server filters both before anything else sees them, so a modified phone cannot get around the filter and no game has to filter on its own.

## What happens

| Text | Where it is checked | When it contains a blocked word |
| --- | --- | --- |
| Nickname | `RoomManager.addPlayer` (`isBlockedNickname`), when the player joins | The join is refused with "This nickname is not allowed, please choose another one". The phone shows the message and the player picks another nickname |
| `text` input | `acceptInput` in `apps/server/src/io/handlers.ts` (`maskBlockedWords`), after the layout checks | The blocked words are replaced with `*`, one per character; the rest of the text is kept as typed. The game receives the masked text |

A nickname is refused rather than masked because "C******" in the lobby is no better than the word itself, and the player is right there to choose another one. A text is masked rather than refused because the player would otherwise lose a whole answer without knowing why.

Masking never makes a text longer, so the `maxLength` of the component still holds.

## What counts as a blocked word

The lists live in `apps/server/src/moderation/blocked-words.ts`. They target insults, slurs and sexual terms in French and English. Mild swearing ("merde", "damn") stays allowed.

There are three lists:

- **Whole words** (`BLOCKED_WORDS`), with an optional final "s". They must not touch another letter: "connards" and "connard69" are hidden, "dispute" and "Scunthorpe" are not.
- **Prefixes** (`BLOCKED_PREFIXES`), for words with many endings: "encul" hides "enculé" and "enculer"; "fuck" hides "fucking"; "nigg" hides every spelling of the slur, and also the rare English verb "niggle".
- **Nickname-only words** (`NICKNAME_ONLY_WORDS`): words that are ordinary in a sentence but not as a name, such as "bite" (an English verb). They are refused in nicknames and never hidden in texts.

Nicknames are checked more strictly than texts, because they are often glued together:

| Nickname | Why it is refused |
| --- | --- |
| `GrosConnard`, `TonPereEncule` | A capital letter starts a new word |
| `Connard69`, `pd`, `Niggy` | Digits do not protect a word; short words and prefixes count too |
| `grosconnard` | Blocked words of 6 letters or more are found anywhere in a nickname |
| `GrosseBite` | Nickname-only word |

Shorter words keep their boundaries even in nicknames, so "Dispute", "Spicy", "Computer", "Montenegro" or "Pedro" stay allowed.

Before comparing, the filter folds the text so that the usual tricks do not work:

| Trick | Example | Seen as |
| --- | --- | --- |
| Case and accents | `ENCULÉ` | `encule` |
| Repeated letters | `connnnnard` | `connard` |
| Lookalike characters | `c0nn4rd`, `@$$hole`, `b1tch` | `connard`, `asshole`, `bitch` |
| One separator between letters | `f.u.c.k`, `p-u-t-e`, `f_d_p` | `fuck`, `pute`, `fdp` |
| Invisible characters | `fu` + zero-width space + `ck` | `fuck` |
| Styled letters | `ｆｕｃｋ` (full-width) | `fuck` |

## Limits

No word filter is complete. This one does not catch:

- letters separated by spaces (`f u c k`): allowing spaces would hide ordinary French, such as "j'ai pu te voir";
- short words glued in lowercase inside a nickname (`salepute`): finding them anywhere would refuse "Dispute" or "Computer";
- new spellings, other languages, or offensive sentences made of ordinary words.

That is why the host keeps the last word: The Pyramid lets the host turn the table talk off, and the host will be able to remove a player (E3-07).

## Adding a word

1. Add a test in `apps/server/src/moderation/text-filter.test.ts`: the word hidden, and an everyday sentence that contains it and must stay intact.
2. Add the word to `BLOCKED_WORDS`, to `BLOCKED_PREFIXES` if it has many endings, or to `NICKNAME_ONLY_WORDS` if it is ordinary in a sentence. Lowercase, without accents: a test checks the format of the lists.
3. Prefer a whole word to a prefix: a short prefix hides innocent words. Remember that a word of 6 letters or more is also found inside nicknames: check that no ordinary name contains it.
