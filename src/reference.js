export const REFERENCE = `George input format (SE212, University of Waterloo)

Directives
  #u <userid>        user id (this server replaces it with a placeholder unless keep_user is set)
  #a <id>            assignment id
  #q <id>            starts a question
  #check <TYPE>      checks the lines that follow, until the next directive
Comments: // to end of line, /* ... */ for blocks.

Check types
  PROP       a single propositional formula
  PRED       a single predicate formula
  PREDTYPES  typed predicate logic
  SEM, SEM_F, SEM_T, SEM_CE   evaluate formulas in a valuation or interpretation
  TP         transformational proof
  ND         natural deduction
  ST         semantic tableaux
  Z          Z specification
  PC         annotated program

Operators
  !  &  |  =>  <=>  true  false  forall  exists
  |- separates premises from the goal

Example
  #u nobody
  #a 01

  #q 01

  #check ND

  a & b |- a

  1) a & b premise
  2) a by and_e on 1

Feedback
  "++ Comment:" lines report checks that passed.
  "-- Error:" lines report problems.
  "Input file had syntax errors" means the file did not parse; line:column messages follow.
  George does not confirm that a solution is completely correct.

Full manual: https://student.cs.uwaterloo.ca/~se212/george/george-docs-1/
`;
