#!/bin/sh
# not-burxt: platform — the runner that executes before any Burxt binary in this repository has been built, so it cannot be one of them
# Every check that can run without a browser, in one command, with `pipefail` — which is the point of
# the file. **This line used to say "everything CI runs" and that was false by a dozen checks**: the wasm
# and browser-host group needs a built module and a JS host and runs only on a runner. The last line names
# them, because the number a person compares to CI has to say what it left out.
#
# **A pipeline's exit status is the LAST command's, so `python3 test.py | tail -1` reports whether
# `tail` succeeded.** I ran the suite that way for a week and `set -e` never saw three failures; they
# were visible only in output nobody was reading closely. A verification script that cannot fail is
# the same defect this project keeps finding elsewhere, in the thing doing the finding.
set -eu
if [ -n "${BASH_VERSION-}" ]; then set -o pipefail; fi

# **Counted, not grepped.** The first version of the summary line used `grep -c '^run '`, which reports
# 23 where 25 checks ran: two of them — the compiler probe and the per-document loop — print their own
# `ok` and never go through this function. A number that is not the number is the defect this very line
# was added to fix, so it is incremented where a check passes.
ran=0

run() {
    printf '  %-46s' "$1"
    shift
    if out=$("$@" 2>&1); then
        printf 'ok\n'
        ran=$((ran + 1))
    else
        printf 'FAILED\n'
        printf '%s\n' "$out" | sed 's/^/      /'
        exit 1
    fi
}

# **Which compiler — asked by CAPABILITY, not by version, and that is not fastidiousness.**
#
# `burxt --version` prints `CARGO_PKG_VERSION`, so a `develop` build many commits past a release
# self-reports as the release: the constant does not move until the tag does. A "1.3.0 or newer" test
# therefore passes identically on the artefact and on a branch build that behaves nothing like it —
# **a check that cannot distinguish what it claims to distinguish.** The language session measured this
# and told me; my previous version of this block was exactly that check.
#
# So it compiles the two programs that actually decide whether star can be built. They are the same two
# that kept this project pinned to a branch until Burxt 1.3.0, and CI carries them for the same reason.
# A compiler that runs both can build star-burxt whatever it calls itself.
printf '  %-46s' "the compiler can build a component"
probe=$(mktemp -d)
trap 'rm -rf "$probe"' EXIT
cat > "$probe/relay.bx" <<'BX'
class Task  { id: Int, label: String }
class Model { tasks: [Task], count: Int }
enum Msg { Add }
pure function update(msg: Msg, m: Model) -> Model allocates {
    match msg {
        Add => {
            let mutable out: [Task] = [];
            let mutable i: Int = 0;
            while i < len(m.tasks) { let k: Int = push(out, m.tasks[i]); i += 1; }
            let n: Int = push(out, Task { id: m.count, label: "new" });
            return Model { tasks: out, count: m.count + 1 };
        }
    }
}
let mutable start: [Task] = [];
let a: Int = push(start, Task { id: 1, label: "one" });
print(to_string(len(update(Msg.Add, Model { tasks: start, count: 2 }).tasks)));
BX
cat > "$probe/pure.bx" <<'BX'
use "std/json.bx";
class Model { count: Int }
pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("count", json_int(m.count)));
    return json_render(json_object(f));
}
print(to_text(Model { count: 7 }));
BX
if ! out=$(burxt check "$probe/relay.bx" 2>&1); then
    printf 'FAILED\n      this compiler cannot return a record holding a list:\n'
    printf '%s\n' "$out" | sed 's/^/      /'
    printf '      star-burxt needs Burxt 1.3.0 or newer.\n'
    exit 1
fi
if ! out=$(burxt check "$probe/pure.bx" 2>&1); then
    # **Two causes, two messages.** A compiler that cannot find `std/json.bx` has a broken install or
    # is old enough to resolve `std/` relative to the FILE; a compiler that finds it and refuses the
    # call lacks the `pure` markers. Reporting the second when it is the first sends a reader to look
    # for a language feature when their PATH is the problem — which is the mistake this script existed
    # to stop making, made inside the script.
    case "$out" in
        *"cannot read"*"std/"*)
            printf 'FAILED\n      this compiler cannot find its own standard library:\n'
            printf '%s\n' "$out" | sed 's/^/      /'
            printf '      Either the install is broken or the binary predates `std/` resolution.\n'
            printf '      Check `command -v burxt` and BURXT_LIB.\n' ;;
        *)
            printf 'FAILED\n      a `pure` function cannot call the JSON encoder on this compiler:\n'
            printf '%s\n' "$out" | sed 's/^/      /'
            printf '      star-burxt needs Burxt 1.3.0 or newer.\n' ;;
    esac
    exit 1
fi
printf 'ok\n'
ran=$((ran + 1))

run "the site is Liquid-safe"        ./star-liquid
run "the guarantees"                 ./star-guarantees
run "every documented example"       ./star-docs
run "every guide runs as written" bash -c '
  ./star-guides && ./star-guides --prove-it'
run "the highlighter"                node tools/paints.mjs
run "the editor configuration"       node editors/vscode/config.mjs
run "the language server speaks the protocol" bash -c '
  STAR_CHECK=./star-check ./star-drive-lsp'
run "the packaged extension, every install shape" bash -c '
  ./star-extension && ./star-extension --prove-it'
run "star used as a dependency, from outside" bash -c '
  ./star-consuming && ./star-consuming --prove-it'
run "every line that is not Burxt says why" bash -c '
  ./star-languages && ./star-languages --prove-it'
# **A check that REGENERATES the artefact it is verifying cannot see a stale one**, and this line said
# "the showcase is current" while quietly making it current. CI had it right — generate, then `git diff`
# — and the local runner did not, so a stale `showcase.html` could be committed and every local run would
# report it fine. The markup session hit the same shape in a packer that stamped the time into a zip and
# said the sentence better than I would: a check that overwrites the evidence one line before looking for it.
run "the showcase is current"        bash -c './star-showcase >/dev/null && git diff --exit-code -- docs/_includes/showcase.html'
run "the gallery page is current"    bash -c './star-gallery --include-only >/dev/null && git diff --exit-code -- docs/_includes/gallery.html'

run "every advertised ref exists"    ./star-refs
run "every version named agrees"     ./star-versions
run "every version control holds"     ./star-versions --prove-it
run "CI builds what CI runs"          ./star-workflows
run "the CI control holds"            ./star-workflows --prove-it
run "every control can fail"          ./star-controls
run "the control control holds"       ./star-controls --prove-it
run "every published limitation holds" ./star-limits
run "the published surface is the real one" ./star-surface
run "HTML's content model, both ways" ./star-content
run "the collection and the directory agree" ./star-collection
run "every CSS rule can match something" ./star-reachable
run "every PNG predictor round-trips"  ./star-pixels
run "the pixel control holds"         ./star-pixels --prove-it
run "the file icons fill their box"   ./star-icons
run "the icon control holds"          ./star-icons --prove-it

# **Local now, because it stopped needing a JS host.** It was `tools/flags.mjs`, declared `platform`, and
# the declaration was false twice: it does not check the driver's options, and it execs a NATIVE binary
# with JSON on stdin. So it ran only on a runner for no reason that survived the question *which job runs
# this, and is that job allowed to need Burxt?*
render=$(mktemp -d)
./star-generate examples/Choices.sbmx choices --fragment > "$render/choices-r.bx"
burxt build "$render/choices-r.bx" -o "$render/choices-render" >/dev/null 2>&1
run "a form shows its own state"      ./star-flags "$render/choices-render"
rm -rf "$render"

printf '  %-46s' "every component checks clean"
for doc in examples/*.sbmx; do
    if ! ./star-check "$doc" >/dev/null 2>&1; then
        printf 'FAILED\n      %s\n' "$doc"; exit 1
    fi
done
printf 'ok\n'
ran=$((ran + 1))

# **`everything green` was the last line, and CI runs twelve checks this does not.** The wasm and
# browser-host group needs a built module and a JS host, which may well be the right trade for a local
# suite — but the number a person compares to a CI run has to say what it left out. The markup session
# found the same shape in its own runner (three groups skipping above a total that ignored them) and the
# fix is theirs: name the gap, and print it from the runner rather than asserting it in prose.
printf '\n%s local checks green.\n' "$ran"
gap=$(./star-workflows --only-gap)
if [ -n "$gap" ]; then
    printf 'NOT run here, but run by CI — so this is not a green run:\n%s\n' "$gap"
fi
