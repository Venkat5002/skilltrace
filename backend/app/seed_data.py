"""The fictional people, courses, notes and tests used as demo data."""
from .models import Role

PEOPLE = {
    Role.admin: [("Asha Menon", "admin@demo.com")],
    Role.instructor: [("Kiran Rao", "instructor@demo.com"), ("Leela Thomas", "leela@demo.com")],
    Role.student: [
        ("Arjun Nair", "student@demo.com"), ("Divya Shetty", "divya@demo.com"),
        ("Farhan Ali", "farhan@demo.com"), ("Meera Joshi", "meera@demo.com"),
        ("Nikhil Verma", "nikhil@demo.com"), ("Sana Kapoor", "sana@demo.com"),
        ("Aditya Kulkarni", "aditya@demo.com"), ("Bhavya Reddy", "bhavya@demo.com"),
        ("Chetan Patel", "chetan@demo.com"), ("Ishita Sen", "ishita@demo.com"),
        ("Kavya Iyer", "kavya@demo.com"), ("Rahul Das", "rahul@demo.com"),
        ("Rohan Gupta", "rohan@demo.com"), ("Sneha Pillai", "sneha@demo.com"),
        ("Tarun Singh", "tarun@demo.com"),
    ],
}

# code, title, description, instructor, enrolled students, {topic: (note title, note text)}
COURSES = [
    ("PY101", "Python Programming", "Core Python for beginners, from variables to functions.",
     "instructor@demo.com", ["student", "divya", "farhan", "meera", "aditya", "bhavya", "chetan", "ishita"], {
         "Variables and Types": ("Python's basic types",
            "A variable is a name that refers to a value. Python works out the type from the value, so no "
            "declaration is needed.\n\nCommon types are int (10), float (2.5), str ('hello') and bool (True). "
            "Use type(x) to check a type and int('5') to convert one.\n\nStrings are immutable: a method such as "
            "upper() returns a new string and leaves the original unchanged."),
         "Loops": ("For loops and while loops",
            "A for loop repeats once for each item in a sequence. range(3) produces 0, 1 and 2, so the end value "
            "is not included.\n\nA while loop repeats as long as its condition is true. If nothing inside the loop "
            "changes the condition, it never ends.\n\nbreak leaves the loop immediately. continue skips to the "
            "next repetition."),
         "Functions": ("Writing functions",
            "A function is a named block of code defined with def. Parameters receive the values passed in, and "
            "return sends a value back. A function without a return statement returns None.\n\nVariables created "
            "inside a function are local, so they cannot be used outside it.\n\nA default value makes a parameter "
            "optional: def greet(name='friend')."),
     }),
    ("DB201", "Database Systems", "Relational design, SQL queries and normalization.",
     "instructor@demo.com", ["student", "meera", "nikhil", "bhavya", "kavya", "rahul", "sneha"], {
         "SQL Basics": ("Selecting and filtering rows",
            "SELECT chooses columns, FROM names the table and WHERE filters rows. ORDER BY sorts the result.\n\n"
            "GROUP BY combines rows that share a value, so aggregates such as COUNT and AVG work per group. Use "
            "HAVING, not WHERE, to filter on an aggregate."),
         "Joins": ("Inner and left joins",
            "An INNER JOIN returns only the rows that match in both tables. A LEFT JOIN returns every row from the "
            "left table and fills the right side with NULL when there is no match.\n\nJoins usually compare a "
            "foreign key in one table with the primary key of another."),
         "Normalization": ("First to third normal form",
            "Normalization reduces repeated data.\n\nFirst normal form: every cell holds a single value. Second "
            "normal form: no column depends on only part of a composite key. Third normal form: non-key columns "
            "do not depend on other non-key columns."),
     }),
    ("ML301", "Machine Learning Basics", "Supervised learning, model evaluation and overfitting.",
     "leela@demo.com", ["divya", "farhan", "sana", "aditya", "ishita", "rohan", "tarun"], {
         "Supervised Learning": ("Regression and classification",
            "Supervised learning trains on examples that already have the right answer, called labels.\n\n"
            "Regression predicts a number, such as a house price. Classification predicts a category, such as "
            "spam or not spam."),
         "Model Evaluation": ("Accuracy, precision and recall",
            "Test a model on data it has not seen.\n\nAccuracy is the share of all predictions that are right. "
            "Precision is the share of predicted positives that are truly positive. Recall is the share of actual "
            "positives the model found. Accuracy misleads when one class is rare."),
     }),
    ("DS102", "Data Structures", "Arrays, stacks, queues and trees, and when to use each one.",
     "instructor@demo.com", ["student", "divya", "nikhil", "chetan", "kavya", "rohan", "sneha", "tarun"], {
         "Arrays and Lists": ("Arrays and linked lists",
            "An array keeps its items next to each other in memory, so reading any item by its index takes the same "
            "short time, O(1). Inserting at the front is slow, O(n), because every other item must move.\n\n"
            "A linked list stores each item in a node that points to the next node. Inserting at the front is fast, "
            "O(1), but reaching the middle means walking from the start, O(n)."),
         "Stacks and Queues": ("Last in first out, first in first out",
            "A stack removes the newest item first (last in, first out). Push adds an item and pop removes one. Undo "
            "buttons and function calls use stacks.\n\nA queue removes the oldest item first (first in, first out). "
            "Enqueue adds at the back and dequeue removes from the front. Printers and ticket counters work this way."),
         "Trees": ("Binary trees and search trees",
            "In a binary tree each node has at most two children. The top node is the root, and a node without "
            "children is a leaf.\n\nIn a binary search tree, smaller values are in the left subtree and larger values "
            "in the right. An inorder walk (left, node, right) therefore visits the values in sorted order. Searching "
            "a balanced tree takes O(log n)."),
     }),
    ("WD202", "Web Development", "Building web pages with HTML, CSS and JavaScript.",
     "leela@demo.com", ["student", "farhan", "sana", "aditya", "bhavya", "kavya", "rahul", "tarun"], {
         "HTML": ("The structure of a page",
            "HTML describes the structure of a page with elements such as headings, paragraphs and links. Most "
            "elements have an opening and a closing tag, like <p>text</p>.\n\nThe a element makes a link and its href "
            "attribute holds the address. The img element shows a picture, and its alt attribute describes the picture "
            "for people who cannot see it."),
         "CSS": ("Styling and layout",
            "CSS controls how HTML looks. A rule has a selector and declarations, as in p { color: green; }. A dot "
            "selects a class and a hash selects an id.\n\nEvery element is a box: content, then padding, border and "
            "margin. Flexbox arranges items in a row or column. Media queries change the design for small screens."),
         "JavaScript": ("Making pages interactive",
            "JavaScript runs in the browser and reacts to events such as clicks. Use const for a name that will not "
            "be reassigned and let for one that will.\n\n=== compares value and type, so 5 === '5' is false. "
            "addEventListener runs a function when something happens. fetch asks a server for data and returns a "
            "promise."),
     }),
    ("OS301", "Operating Systems", "Processes, memory and deadlocks.",
     "leela@demo.com", ["meera", "nikhil", "sana", "chetan", "ishita", "rohan", "sneha"], {
         "Processes": ("Processes and threads",
            "A process is a program that is running. It has its own memory. Threads inside one process share that "
            "memory, so they are lighter but must be careful with shared data.\n\nThe scheduler decides which process "
            "uses the CPU next. Round robin gives each one a short time slice in turn. Switching from one process to "
            "another is called a context switch."),
         "Memory Management": ("Paging and virtual memory",
            "Paging splits a process into fixed-size pages and physical memory into frames of the same size. The page "
            "table records which frame holds each page.\n\nVirtual memory lets programs use more memory than is "
            "physically present by keeping some pages on disk. A page fault happens when a needed page is not in "
            "memory. Too many page faults cause thrashing."),
         "Deadlocks": ("The four conditions of deadlock",
            "In a deadlock, processes wait for each other forever. Four conditions must hold together: mutual "
            "exclusion, hold and wait, no preemption, and circular wait.\n\nPreventing any one of them prevents "
            "deadlock. For example, asking for resources in a fixed order stops circular wait. The Banker's algorithm "
            "avoids deadlock by granting only requests that keep the system in a safe state."),
     }),
]

# A short second note for each topic.
REVISION = {
    "Variables and Types": "int('5') gives 5.\n'3' + '4' gives '34', not 7.\nA name cannot start with a digit.\nStrings never change in place.",
    "Loops": "range(2, 8, 2) gives 2, 4 and 6.\nbreak ends the loop. continue skips one repetition.\nCheck that a while loop can stop.",
    "Functions": "No return statement means the result is None.\nVariables inside a function are local.\n*args collects extra values into a tuple.\nAvoid a list as a default value.",
    "SQL Basics": "WHERE filters rows. HAVING filters groups.\nUse IS NULL, never = NULL.\nDISTINCT removes duplicate rows.\nAVG ignores NULL.",
    "Joins": "INNER JOIN: only matching rows.\nLEFT JOIN: every row from the left table.\nRows without a match show NULL.\nCROSS JOIN pairs every row with every row.",
    "Normalization": "1NF: one value in each cell.\n2NF: depend on the whole key.\n3NF: depend on nothing but the key.\nDenormalize only to read faster.",
    "Supervised Learning": "Labels are the right answers.\nRegression gives a number. Classification gives a category.\nOverfitting: good on training data, poor on new data.",
    "Model Evaluation": "Precision: of those predicted positive, how many are right?\nRecall: of the real positives, how many were found?\nF1 combines both.",
    "Arrays and Lists": "Array index: O(1).\nArray insert at the front: O(n).\nLinked list insert at the front: O(1).\nBinary search needs sorted data.",
    "Stacks and Queues": "Stack: last in, first out.\nQueue: first in, first out.\nFunction calls use a stack.\nBreadth-first search uses a queue.",
    "Trees": "Binary tree: at most two children.\nSearch tree: smaller left, larger right.\nInorder walk gives sorted values.\nA leaf has no children.",
    "HTML": "a makes a link. img shows a picture.\nh1 is the main heading.\nalt describes a picture.\nUse label for every form field.",
    "CSS": ".name selects a class. #name selects an id.\nPadding is inside the border. Margin is outside.\nMedia queries help with phones.",
    "JavaScript": "Use === to compare.\nconst cannot be reassigned.\nfetch returns a promise.\nArrays count from 0.",
    "Processes": "Process: own memory.\nThreads: shared memory.\nRound robin uses time slices.\nA context switch takes time.",
    "Memory Management": "Pages are virtual. Frames are physical.\nThe page table links them.\nPage fault: the page is not in memory.\nToo many faults: thrashing.",
    "Deadlocks": "Four conditions: mutual exclusion, hold and wait, no preemption, circular wait.\nBreak one to prevent deadlock.",
}

# Official guides, one for each course.
LINKS = {
    "PY101": ("Official Python tutorial", "https://docs.python.org/3/tutorial/"),
    "DB201": ("PostgreSQL tutorial", "https://www.postgresql.org/docs/current/tutorial.html"),
    "ML301": ("scikit-learn user guide", "https://scikit-learn.org/stable/user_guide.html"),
    "DS102": ("Data structures in Python", "https://docs.python.org/3/tutorial/datastructures.html"),
    "WD202": ("MDN: learn web development", "https://developer.mozilla.org/en-US/docs/Learn_web_development"),
    "OS301": ("Linux kernel documentation", "https://docs.kernel.org/"),
}

# Which questions of each topic a test uses, and who has taken it.
# scores = {student: number of correct answers in each topic, in topic order}
# course, title, minutes, pass %, question numbers, released, days ago, scores
TESTS = [
    ("PY101", "Python Fundamentals", 20, 50, range(0, 4), True, 9,
     {"student": (4, 3, 1), "divya": (4, 4, 3), "farhan": (2, 1, 1), "meera": (3, 4, 4),
      "aditya": (4, 2, 3), "bhavya": (3, 3, 2), "chetan": (2, 2, 1), "ishita": (4, 4, 4)}),
    ("DB201", "SQL and Table Design", 20, 50, range(0, 4), True, 6,
     {"student": (3, 4, 1), "meera": (4, 3, 3), "nikhil": (3, 1, 2),
      "bhavya": (4, 4, 2), "kavya": (4, 3, 4), "rahul": (2, 1, 1), "sneha": (3, 3, 1)}),
    ("ML301", "Learning and Evaluation", 15, 60, range(0, 4), True, 4,
     {"divya": (4, 3), "farhan": (3, 1), "sana": (4, 4), "aditya": (3, 3), "ishita": (4, 2), "rohan": (2, 1)}),
    ("ML301", "Evaluation Checkpoint", 10, 50, range(4, 6), False, 1, {"divya": (2, 1), "farhan": (1, 0)}),
    ("PY101", "Python Practice Quiz", 10, 50, range(4, 6), False, 0, {}),
    ("DB201", "Database Practice Quiz", 10, 50, range(4, 6), False, 0, {}),
    ("DS102", "Data Structures Basics", 20, 50, range(0, 4), True, 5,
     {"student": (4, 3, 2), "divya": (4, 4, 3), "nikhil": (2, 3, 1), "chetan": (3, 1, 1),
      "kavya": (4, 4, 4), "rohan": (2, 2, 1), "sneha": (4, 3, 3)}),
    ("DS102", "Data Structures Quiz", 10, 50, range(4, 6), False, 0, {}),
    ("WD202", "Web Basics Test", 20, 50, range(0, 4), False, 2,
     {"student": (4, 3, 3), "farhan": (3, 2, 1), "sana": (4, 4, 3), "aditya": (3, 3, 2), "kavya": (4, 4, 4)}),
    ("WD202", "Web Development Quiz", 10, 50, range(4, 6), False, 0, {}),
    ("OS301", "Processes and Memory Test", 20, 50, range(0, 4), True, 3,
     {"meera": (4, 3, 4), "nikhil": (3, 1, 2), "sana": (4, 3, 3), "chetan": (2, 1, 1),
      "ishita": (4, 4, 3), "rohan": (3, 2, 1)}),
    ("OS301", "Operating Systems Quiz", 10, 50, range(4, 6), False, 0, {}),
]
