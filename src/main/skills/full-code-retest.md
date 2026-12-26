---
name: "full-code-retest"
description: "Use when a new version of an already reviewed application arrives to check fixes: compare versions, rerun earlier tests, judge each finding strictly and deliver a retest report and fix guide."
---

# Security code retest

Follow the ground rules, report format, fix guide and test pack sections of the full-code-review skill.

## Needed

The previous report, the previous source package and the new one. The earlier test pack saves most of the work. Say clearly if any is missing.

## Steps

1. Compare old and new packages file by file. If nothing changed, say so and do not run a retest. If only one side (API or frontend) changed, ask whether the right package was sent.
2. Note anything the developers say was retired. Mark those findings Retired after checking the code.
3. Rerun the earlier attacks on the old and new versions and compare the output. Check that tests are configured properly: a request rejected for a setup reason proves nothing.
4. Test each new protection for ways around it, side effects on real users and behaviour with production settings missing.
5. Review all changed files for new problems.
6. Run the developers' tests and the package audit again. New advisories can appear without code changes.

## Judging

1. Be unbiased. Results are Fixed, Partly fixed, Not fixed or Retired.
2. Credit real fixes. For each Partly fixed, state what was done and what is left.
3. A risk the user accepts stays Partly fixed or Not fixed, recorded as accepted. Never change it to Fixed.
4. If an earlier report missed something, say so.

## Report

Executive summary with counts, then release blockers, results table, open findings in full, fixed findings each with code and test output, checks before going live, Tests Run and limits.

The report must make sense to someone who has never seen an earlier one.

1. Write out every finding that is still open in full, every time: Not fixed, Partly fixed, accepted risk, carried over and new alike. Each has Description, Evidence (code and test output), Impact and Recommendation.
2. Never replace an explanation with "see the last report" or a one line summary table.
3. For a finding carried over because its code was not received, repeat the full explanation and earlier evidence, give the date and version they came from, and say it was not rerun.
4. For each Partly fixed, show what was done and what is left, each with evidence.
5. The fix guide covers every open finding too.