import random

# Curated pool of distinctive, higher-standard vocabulary words and refined idioms.
# Avoids everyday words (like courage, drive, happy, book, day, run).
CURATED_TOPICS = [
    {"topic": "ephemeral", "search_word": "ephemeral", "kind": "Word", "prompt": "Describe something ephemeral that you still remember vividly."},
    {"topic": "perspicacious", "search_word": "perspicacious", "kind": "Word", "prompt": "Who is the most perspicacious thinker you have met?"},
    {"topic": "equanimity", "search_word": "equanimity", "kind": "Word", "prompt": "How do you keep your equanimity during a tense situation?"},
    {"topic": "ubiquitous", "search_word": "ubiquitous", "kind": "Word", "prompt": "Name a piece of technology that has become ubiquitous."},
    {"topic": "magnanimous", "search_word": "magnanimous", "kind": "Word", "prompt": "Share a moment when someone acted in a magnanimous way."},
    {"topic": "mellifluous", "search_word": "mellifluous", "kind": "Word", "prompt": "Which voice, instrument, or sound feels mellifluous to you?"},
    {"topic": "laconic", "search_word": "laconic", "kind": "Word", "prompt": "When is a laconic reply stronger than a long explanation?"},
    {"topic": "alacrity", "search_word": "alacrity", "kind": "Word", "prompt": "What invitation would you accept with immediate alacrity?"},
    {"topic": "halcyon", "search_word": "halcyon", "kind": "Word", "prompt": "Describe a halcyon period from your past."},
    {"topic": "ineffable", "search_word": "ineffable", "kind": "Word", "prompt": "Have you ever experienced an ineffable moment in nature?"},
    {"topic": "labyrinthine", "search_word": "labyrinthine", "kind": "Word", "prompt": "Talk about a labyrinthine city, story, or problem you navigated."},
    {"topic": "quixotic", "search_word": "quixotic", "kind": "Word", "prompt": "Is pursuing a quixotic dream brave or impractical?"},
    {"topic": "verisimilitude", "search_word": "verisimilitude", "kind": "Word", "prompt": "What gives a novel or film a strong sense of verisimilitude?"},
    {"topic": "anachronism", "search_word": "anachronism", "kind": "Word", "prompt": "What modern habit might look like an anachronism in fifty years?"},
    {"topic": "palimpsest", "search_word": "palimpsest", "kind": "Word", "prompt": "Which historic city feels like a living palimpsest to you?"},
    {"topic": "zeitgeist", "search_word": "zeitgeist", "kind": "Word", "prompt": "What idea best captures today's zeitgeist?"},
    {"topic": "catharsis", "search_word": "catharsis", "kind": "Word", "prompt": "What book, song, or activity brings you catharsis?"},
    {"topic": "fastidious", "search_word": "fastidious", "kind": "Word", "prompt": "In what area of life are you most fastidious?"},
    {"topic": "obfuscate", "search_word": "obfuscate", "kind": "Word", "prompt": "Why do people sometimes obfuscate a simple truth?"},
    {"topic": "sycophant", "search_word": "sycophant", "kind": "Word", "prompt": "How can you tell honest praise apart from a sycophant's flattery?"},
    {"topic": "dichotomy", "search_word": "dichotomy", "kind": "Word", "prompt": "Explain a false dichotomy people often argue about."},
    {"topic": "esoteric", "search_word": "esoteric", "kind": "Word", "prompt": "What esoteric hobby or subject fascinates you?"},
    {"topic": "taciturn", "search_word": "taciturn", "kind": "Word", "prompt": "How do you connect with someone who is naturally taciturn?"},
    {"topic": "sanguine", "search_word": "sanguine", "kind": "Word", "prompt": "What keeps you sanguine when plans remain uncertain?"},
    {"topic": "recalcitrant", "search_word": "recalcitrant", "kind": "Word", "prompt": "How would you work patiently with a recalcitrant teammate?"},
    {"topic": "pernicious", "search_word": "pernicious", "kind": "Word", "prompt": "What small daily habit can have a pernicious effect over time?"},
    {"topic": "salient", "search_word": "salient", "kind": "Word", "prompt": "What is the most salient lesson you learned this year?"},
    {"topic": "sagacious", "search_word": "sagacious", "kind": "Word", "prompt": "Recall the most sagacious piece of advice you have heard."},
    {"topic": "vicissitude", "search_word": "vicissitude", "kind": "Word", "prompt": "How do you stay grounded through life's vicissitudes?"},
    {"topic": "iconoclast", "search_word": "iconoclast", "kind": "Word", "prompt": "Which historical iconoclast changed how people think?"},
    {"topic": "ebullient", "search_word": "ebullient", "kind": "Word", "prompt": "What event usually puts you in an ebullient mood?"},
    {"topic": "circumspect", "search_word": "circumspect", "kind": "Word", "prompt": "When is it wise to be circumspect before speaking?"},
    {"topic": "disparate", "search_word": "disparate", "kind": "Word", "prompt": "Share two disparate interests that somehow complement each other."},
    {"topic": "epiphany", "search_word": "epiphany", "kind": "Word", "prompt": "Describe a sudden epiphany that changed your perspective."},
    {"topic": "cut the Gordian knot", "search_word": "knot", "kind": "Phrase", "prompt": "When did a bold shortcut cut the Gordian knot for you?"},
    {"topic": "Pyrrhic victory", "search_word": "victory", "kind": "Phrase", "prompt": "Give an example of a success that felt like a Pyrrhic victory."},
    {"topic": "throw down the gauntlet", "search_word": "gauntlet", "kind": "Phrase", "prompt": "When did someone's challenge motivate you to step up?"},
    {"topic": "burn the midnight oil", "search_word": "midnight", "kind": "Phrase", "prompt": "What project was truly worth burning the midnight oil for?"},
    {"topic": "castles in the air", "search_word": "castle", "kind": "Phrase", "prompt": "How do you turn ambitious plans from castles in the air into reality?"},
    {"topic": "read between the lines", "search_word": "lines", "kind": "Phrase", "prompt": "Tell about a moment when reading between the lines mattered."},
    {"topic": "the elephant in the room", "search_word": "elephant", "kind": "Phrase", "prompt": "Why is it so hard to address the elephant in the room?"},
    {"topic": "keep your powder dry", "search_word": "powder", "kind": "Phrase", "prompt": "When is patience better than acting immediately?"},
    {"topic": "cross the Rubicon", "search_word": "river", "kind": "Phrase", "prompt": "What decision felt like crossing the Rubicon with no turning back?"},
    {"topic": "a flash in the pan", "search_word": "flash", "kind": "Phrase", "prompt": "Which trend turned out to be just a flash in the pan?"},
    {"topic": "weather the storm", "search_word": "storm", "prompt": "What mindset helps people weather the storm during tough seasons?"},
]


def pick_unseen_topics(excluded: set[str], count: int = 8) -> list[dict]:
    """Return up to `count` shuffled topics not present in `excluded`."""
    normalized = {w.strip().lower() for w in excluded if w and w.strip()}
    available = [
        item
        for item in CURATED_TOPICS
        if item["topic"].lower() not in normalized
        and item["search_word"].lower() not in normalized
    ]
    random.shuffle(available)
    return available[:count]
