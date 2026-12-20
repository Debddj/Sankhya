import type { FormulaEntry, SyllabusNode } from "@/db/types";

const TOPIC_INTUITION: Record<string, string> = {
  "bayes-theorem": "Bayes' theorem is evidence re-weighting. Start from the prior probability of a hypothesis, multiply by how likely the observed evidence is under each hypothesis, then renormalize. The denominator is just the total probability of the evidence.",
  "conditional-probability": "Conditioning shrinks the sample space to the event you observed. $P(A\\mid B)$ is the fraction of $B$'s probability that also lies in $A$ — it is not the same direction as $P(B\\mid A)$.",
  "independent-events": "Independence means conditioning on one event does not move the other's probability: $P(A\\mid B)=P(A)$. Mutually exclusive events with positive probability are the opposite — they are strongly dependent.",
  "binomial-distribution": "A binomial count asks: out of $n$ independent yes/no trials with the same success probability, how many succeed? Each value's probability sums the ways to choose which trials succeed.",
  "poisson-distribution": "Poisson counts rare, independent arrivals in a fixed interval. The parameter $\\lambda$ is both the mean and the variance, so one observation tells you the spread. It is discrete, even though it is cross-listed near continuous distributions.",
  "exponential-distribution": "The exponential distribution models waiting time until the next Poisson event. Its memorylessness means any time already waited does not change the remaining wait distribution.",
  "normal-distribution": "A normal variable is symmetric around $\\mu$ with spread $\\sigma$; almost all mass sits within three standard deviations. Affine transformations keep it normal, which is why $z$-scores work.",
  "central-limit-theorem": "Averages of many independent, finite-variance observations become approximately normal around the population mean. The spread shrinks by $\\sqrt n$, so quadrupling the sample size only halves the standard error.",
  "confidence-interval": "A confidence interval is a procedure, not a probability statement about a fixed parameter after the sample is drawn. Repeated samples produce intervals that cover the true parameter at the stated rate.",
  "eigenvalues-eigenvectors": "An eigenvector is a direction a linear map does not rotate — the map only scales it by $\\lambda$. Trace and determinant summarize the eigenvalues: their sum and their product.",
  "projection-matrix": "An orthogonal projection drops the component of a vector perpendicular to a subspace. Applying it twice changes nothing, which is exactly the idempotent identity $P^2=P$ plus symmetry $P^T=P$.",
  "orthogonal-matrix": "An orthogonal matrix rotates or reflects without stretching. It preserves lengths and angles, so $Q^TQ=I$ and $|\\det Q|=1$.",
  "idempotent-matrix": "If $P^2=P$, then acting twice is the same as acting once. Its minimal polynomial $x(x-1)$ has distinct roots, so it is diagonalizable with eigenvalues only $0$ and $1$.",
  "quadratic-forms": "A quadratic form $x^TAx$ measures how a symmetric matrix stretches energy in direction $x$. Positive definiteness means every nonzero direction gives a strictly positive value, equivalent to all eigenvalues being positive.",
  "svd": "SVD factors any matrix into a rotation, a diagonal scaling by singular values, and another rotation: $A=U\\Sigma V^T$. The singular values are the semi-axis lengths of the ellipse the unit circle maps to.",
  "eigenvalues": "Eigenvalues are the intrinsic scaling factors of a linear transformation; they are independent of the basis you use to write the matrix.",
  "taylor-series": "A Taylor polynomial matches a smooth function's value and first few derivatives at one point. Near that point it approximates the function; far away, the error can grow quickly.",
  "maxima-minima": "For a differentiable function on the interior, a local extremum needs $f'(c)=0$. The second derivative decides whether the slope is turning upward (minimum) or downward (maximum); a zero second derivative is inconclusive.",
  "limits": "A limit describes what values a function approaches near a point, not necessarily at the point. One-sided limits must agree for the two-sided limit to exist.",
  "binary-search": "Binary search repeatedly discards half the remaining sorted interval by comparing the target to the middle element. It needs sorted order and an invariant that the target can only lie inside the current interval.",
  "insertion-sort": "Insertion sort grows a sorted prefix by shifting larger elements right and inserting the next item in place. It is adaptive: nearly sorted arrays take linear time.",
  "mergesort": "Merge sort splits the array in half, sorts each half recursively, then merges two sorted runs in linear time. The balanced recurrence gives $O(n\\log n)$ time and predictable behaviour.",
  "quicksort": "Quicksort partitions around a pivot so smaller elements sit left and larger sit right, then recurses. Average time is $O(n\\log n)$, but consistently extreme pivots create $O(n^2)$ work.",
  "dijkstra": "Dijkstra settles vertices in increasing order of tentative distance. When a vertex is popped with the smallest distance, nonnegative edge weights guarantee no later path can improve it.",
  "attribute-closure": "The closure $X^+$ is everything a set of attributes $X$ deterministically forces via the functional dependencies. Start with $X$ and repeatedly apply any FD whose left side is already included.",
  "bcnf": "A relation is in BCNF when every nontrivial functional dependency has a superkey on its left side. It removes every redundancy caused by a non-key determinant.",
  "3nf": "3NF relaxes BCNF: a nontrivial $X\\to A$ is allowed when $X$ is a superkey or $A$ is prime (part of some candidate key).",
  "snowflake-schema": "A snowflake schema normalizes dimension tables into chains of smaller tables, trading extra joins for less redundancy; a star schema keeps dimensions denormalized around the fact table.",
  "star-schema": "A star schema puts one fact table at the centre with denormalized dimension tables radiating outward. It favours fast analytical joins and simple roll-ups.",
  "ridge-regression": "Ridge regression adds an $L_2$ penalty on coefficients to ordinary least squares. It shrinks correlated coefficients together toward zero, improves conditioning when $X^TX$ is singular, and never sets coefficients exactly to zero.",
  "logistic-regression": "Logistic regression models log-odds as a linear function of the features and squashes it with the sigmoid. The output is a probability between zero and one; the decision boundary sits at probability $0.5$.",
  "svm": "A hard-margin linear SVM finds the separating hyperplane with the widest margin. Only points on or inside the margin — the support vectors — determine the boundary.",
  "decision-trees": "A decision tree splits data by feature thresholds to make child nodes purer. Gini and entropy measure impurity; the split with the largest impurity reduction is chosen greedily.",
  "pca": "PCA rotates the coordinate system to align with the directions of greatest variance. The first principal component is the unit direction maximizing projected variance, found from the covariance matrix's top eigenvector.",
  "bias-variance-trade-off": "Bias is systematic error from an overly simple model; variance is sensitivity to the particular training sample. Increasing flexibility generally lowers bias but raises variance.",
  "k-folds-cross-validation": "In $k$-fold cross-validation, data is split into $k$ disjoint folds. Each fold serves once as validation while the other $k-1$ train the model.",
  "bayesian-networks": "A Bayesian network compactly encodes a joint distribution as a DAG: each variable depends only on its parents. The factorization turns a table exponential in variables into local conditional tables.",
  "d-separation": "Two variables are d-separated given evidence when every path between them is blocked — by a chain/fork middle node in the evidence, or by a collider whose entire descendant set is outside the evidence.",
  "variable-elimination": "Variable elimination computes exact marginals by summing out one variable at a time while multiplying only the factors that mention it. Ordering matters because it controls intermediate factor sizes.",
  "a-star": "A* expands nodes by $f(n)=g(n)+h(n)$: cost so far plus estimated cost to the goal. With an admissible heuristic it is optimal; consistency keeps $f$ from decreasing along paths.",
  "alpha-beta-pruning": "Alpha–beta pruning skips branches that can never affect the minimax value. It preserves the exact root value while cutting the number of evaluated nodes.",
  "ratios-percentages": "Successive percentage changes compose multiplicatively: a $20\\%$ rise then a $20\\%$ fall multiplies by $1.2\\times0.8=0.96$, not by $1$.",
  "paper-folding": "Each unfold reflects every punched hole across the fold line. Punching $k$ folds away from creases produces $2^k$ symmetric holes; punching on a crease merges pairs.",
  "sql": "SQL queries describe the result set, not the loop. `WHERE` filters rows before grouping; `DISTINCT` removes duplicate non-null values; aggregates ignore `NULL` unless told otherwise.",
};

const SECTION_FRAMING: Record<string, string> = {
  "probability-statistics": "Probability gives you a language for uncertainty; statistics turns data into decisions under that uncertainty.",
  "linear-algebra": "Linear algebra studies structure that survives changes of coordinates — directions, subspaces, and the scaling a transformation applies.",
  "calculus-optimization": "Calculus measures instantaneous change and turns optimization into finding where the derivative changes sign or vanishes.",
  "programming-dsa": "Data structures and algorithms trade time against space; complexity analysis tells you which trade wins as the input grows.",
  "database-warehousing": "Database theory separates logical correctness (dependencies, normal forms) from physical efficiency (indexes, storage) and analytical modelling.",
  "machine-learning": "Machine learning balances fitting the training signal against generalizing to unseen data — every method is a different answer to that trade.",
  "artificial-intelligence": "AI search and reasoning methods are built from a state/representation, a goal condition, and a strategy for exploring or combining knowledge.",
  "general-aptitude": "General aptitude rewards careful reading and structured reasoning more than memorized shortcuts.",
};

const FEYNMAN_PROMPTS: Record<string, string> = {
  "bayes-theorem": "Explain why the base-rate matters in Bayes' theorem using a medical test example, in 2–3 sentences.",
  "central-limit-theorem": "Explain what the CLT says and why the standard error shrinks like $1/\\sqrt n$, in 2–3 sentences.",
  "ridge-regression": "Explain why ridge regression shrinks correlated features together while Lasso tends to pick one, in 2–3 sentences.",
  "d-separation": "Explain why observing a collider opens a path between its parents, while observing a chain middle node blocks it.",
  "projection-matrix": "Explain why an orthogonal projection matrix is symmetric and idempotent, in 2–3 sentences.",
  "svd": "Explain what singular values mean geometrically for the unit circle under a matrix, in 2–3 sentences.",
  "bcnf": "Explain the difference between BCNF and 3NF using the prime-attribute exception, in 2–3 sentences.",
};

export interface LessonContent {
  intuition: string;
  rigor: string;
  traps: string[];
  feynmanPrompt: string;
}

export function buildLesson(node: SyllabusNode, options: { moduleNode?: SyllabusNode; formulas: FormulaEntry[] }): LessonContent {
  const { moduleNode, formulas } = options;
  const sectionFrame = SECTION_FRAMING[node.sectionId] ?? "";
  const curated = TOPIC_INTUITION[node.id];
  const linkedFormulas = formulas.filter((formula) => formula.nodeId === node.id);
  const intuition = curated
    ?? `${node.description} ${linkedFormulas[0] ? linkedFormulas[0].note : sectionFrame}`
    + (node.kind === "topic" ? "\n\nBefore reaching for a formula, write down what is given, what is being asked, and which units or objects are being counted." : "");

  const traps = node.examTrapNotes.length
    ? node.examTrapNotes
    : ["State the domain and the direction of any implication before calculating.", "Check endpoint inclusion, rounding rules and whether the question asks for a necessary or sufficient condition."];

  const formulaBlock = linkedFormulas.length
    ? linkedFormulas.map((formula) => `**${formula.title}**\n\n${formula.formulaLatex}\n\n${formula.note}`).join("\n\n")
    : "_No formula is pinned to this micro-topic yet — add one from the lesson workspace._";

  const rigor = [
    "### Working definition",
    node.description,
    moduleNode ? `### Syllabus context\n${moduleNode.sourceText}` : "",
    `### Core relation\n${formulaBlock}`,
    "### Conditions and boundaries",
    traps.map((trap) => `- ${trap}`).join("\n"),
  ].filter(Boolean).join("\n\n");

  const feynmanPrompt = FEYNMAN_PROMPTS[node.id]
    ?? `Explain ${node.title} in 2–3 sentences: what problem it solves, the exact condition it needs, and one tempting mistake.`;

  return { intuition, rigor, traps, feynmanPrompt };
}
