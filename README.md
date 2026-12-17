# Flightline · DO-178B/C trace review

An offline review aid for avionics verification engineers. Check a single requirements baseline against a test execution snapshot for one target build. Version 0.1.0.

**Assurance boundary** — This prototype checks links and recorded outcomes. It cannot establish requirements coverage, test adequacy or compliance. B and C are report labels and use identical rules. No qualification or certification credit is claimed. Independently check source completeness, selected executions and findings before acting on them.

## Try it locally

1. Use **Code → Download ZIP** on GitHub and extract the folder. Keep the files together.
2. Open **index.html** in desktop Chrome. No server, installation, network connection or build step is needed.
3. The synthetic sample opens automatically. Select **All rows** to see passes too. Search by requirement or test ID, then sort by clicking a column. The final column shows 1-based source lines in requirements / tests / links order, counting the header as line 1.
4. To repeat the sample from disk, select **Import CSV files**, enter any project name, baseline **B1**, target build **X2**, and choose the three matching files in **sample/**.
5. Export HTML for reading or JSON for processing. Both include the full review regardless of filters, source filenames, SHA-256 digests, version, rules and review context. Built-in sample digests describe the embedded UTF-8 strings with LF endings. Disk imports hash the original bytes.

No runtime dependencies, network calls, analytics or application database. Reloading resets the review to sample data. Protect downloaded reports and source exports under project controls. **This is a public repository. Never commit project data.**

## CSV contract

Use UTF-8 with a header, exactly these columns in any order, and one record per line. Quoted commas and doubled quotes are supported. IDs are case-sensitive strings. Leading zeros are significant. Surrounding whitespace, control characters, missing IDs, inconsistent baselines and duplicate entity IDs are rejected.

| File | Header | Meaning |
| --- | --- | --- |
| requirements.csv | req_id,baseline | One row per requirement, at least one required |
| tests.csv | test_id,baseline,build,result | One row per test. Choose the relevant execution upstream. Use PASS, FAIL or BLOCKED, or leave both build and result empty for unexecuted tests |
| links.csv | req_id,test_id,baseline | One pair per row. Multiple tests per requirement and shared tests are allowed |

Test and link files may contain only headers. Failed validation clears the previous review. Large files are parsed in memory on the UI thread. Use representative synthetic data to check performance before a pilot.

## Interpreting findings

Only pairs with two known endpoints count as valid. Duplicate pairs generate warnings. A broken pair appears separately even if the same requirement also has a passing test. A test with no valid requirement is an orphan. A requirement is affected if it has no valid test, or any valid test lacks a PASS on the target build. A wrong-build result retains its original outcome in the result column. Findings count rows, while affected requirements count distinct IDs.

The sample has five requirements and five valid links. R1 has only a passing test. R2 has a pass and a failure, R3 has an old result, R4 has no execution, and R5 references missing test T99. R5 also has no valid test. T5 is an orphan. Expect **six findings, four affected requirements and eight total rows**.

## Verification

From the extracted directory with Node.js 22, run:

    node --test trace.test.js

The suite includes malformed inputs, escaped output, shared tests and a synthetic 10,000 requirement / 10,000 test / 50,000 link run. The optional browser test requires desktop Chrome and Playwright available to Node. Run:

    node browser-smoke.cjs

It opens the local app in headless Chrome offline and checks sample counts, search, import, both downloads, mobile width and invalid reimport. For a pilot, repeat manually in the intended browser, compare every finding against an independent review, and record timing and discrepancies. Edge and real project datasets have not been validated.
