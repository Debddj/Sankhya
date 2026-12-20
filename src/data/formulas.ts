import type { FormulaEntry, SectionId } from "@/db/types";

const seeds: Array<[string, SectionId, string, string, string, string]> = [
  ["bayes", "probability-statistics", "bayes-theorem", "Bayes' theorem", "$P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}$", "Conditioning reverses the direction of evidence."],
  ["variance", "probability-statistics", "conditional-variance", "Variance identity", "$\\operatorname{Var}(X)=E[X^2]-E[X]^2$", "Variance is unchanged by a constant translation."],
  ["clt", "probability-statistics", "central-limit-theorem", "CLT standard error", "$\\operatorname{SE}(\\bar X)=\\frac{\\sigma}{\\sqrt n}$", "Independent observations with finite variance."],
  ["eigen", "linear-algebra", "eigenvalues-eigenvectors", "Eigenvalue equation", "$Av=\\lambda v,\\quad v\\ne0$", "Trace is the eigenvalue sum; determinant is their product."],
  ["projection", "linear-algebra", "projection-matrix", "Orthogonal projection", "$P=A(A^TA)^{-1}A^T$", "Requires linearly independent columns of $A$."],
  ["svd", "linear-algebra", "svd", "Singular value decomposition", "$A=U\\Sigma V^T$", "Singular values are nonnegative and ordered by convention."],
  ["taylor", "calculus-optimization", "taylor-series", "Taylor polynomial", "$T_n(x)=\\sum_{k=0}^n\\frac{f^{(k)}(a)}{k!}(x-a)^k$", "A polynomial approximation near the expansion point."],
  ["convex", "calculus-optimization", "optimization-single-variable", "Stationary point test", "$f'(c)=0,\\quad f''(c)>0\\Rightarrow\\text{strict local minimum}$", "Zero second derivative leaves the test inconclusive."],
  ["binary-search", "programming-dsa", "binary-search", "Binary search complexity", "$T(n)=T(n/2)+O(1)=O(\\log n)$", "Requires sorted data and a valid midpoint invariant."],
  ["master", "programming-dsa", "mergesort", "Merge sort recurrence", "$T(n)=2T(n/2)+O(n)=O(n\\log n)$", "Applies to balanced splitting and linear merging."],
  ["closure", "database-warehousing", "attribute-closure", "Attribute closure", "$X^+=\\{A:X\\to A\\text{ is implied by }F\\}$", "Compute by repeatedly applying applicable functional dependencies."],
  ["normalization", "database-warehousing", "data-normalization", "Min–max normalization", "$x'=\\frac{x-x_{\\min}}{x_{\\max}-x_{\\min}}$", "Constant columns need an explicit zero-range policy."],
  ["sigmoid", "machine-learning", "logistic-regression", "Logistic link", "$p(y=1\\mid x)=\\frac{1}{1+e^{-w^Tx-b}}$", "Outputs a probability, not a log-odds score."],
  ["ridge", "machine-learning", "ridge-regression", "Ridge objective", "$\\min_\\beta\\lVert y-X\\beta\\rVert^2+\\lambda\\lVert\\beta\\rVert^2$", "Scale features before applying a shared penalty."],
  ["astar", "artificial-intelligence", "a-star", "A* evaluation", "$f(n)=g(n)+h(n)$", "Admissible $h$ never overestimates true remaining cost."],
  ["bayes-factor", "artificial-intelligence", "bayesian-networks", "Bayesian network factorization", "$P(x_1,\\ldots,x_n)=\\prod_iP(x_i\\mid\\operatorname{Pa}(x_i))$", "Each variable depends directly on its parents in the DAG."],
  ["percentage", "general-aptitude", "ratios-percentages", "Successive percentage change", "$x'=x(1+r_1)(1+r_2)$", "Percentage changes compose multiplicatively, not additively."],
  ["probability", "general-aptitude", "elementary-statistics-probability", "Classical probability", "$P(A)=\\frac{|A|}{|\\Omega|}$", "Valid when elementary outcomes are equally likely."],
];

export function defaultFormulaEntries(): FormulaEntry[] {
  const now = new Date().toISOString();
  return seeds.map(([id, sectionId, nodeId, title, formulaLatex, note]) => ({ id, sectionId, nodeId, title, formulaLatex, note, pinned: false, updatedAt: now }));
}
