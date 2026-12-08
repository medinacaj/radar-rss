"""Loopback-only Chromium benchmark; not field data or a timing gate."""
import json
from statistics import median
from count_regressions import CountRegressions

CASE = """() => {
 const old = newsSearchText;
 let calls = 0;
 newsSearchText = (...args) => { calls++; return old(...args); };
 const feed = [], dashboard = [], text = [], out = {};
 try {
  for (let i = 0; i < 15; i++) {
   state.search = state.mutedKeywords = '';
   calls = 0; const t = performance.now();
   const a=applyFilters('all'), u=applyFilters('unread'), s=applyFilters('saved');
   feed.push(performance.now()-t);
   const dashStart=performance.now(); const d=dashboardEligible();
   dashboard.push(performance.now()-dashStart);
   out.plain_calls = calls; out.counts = [a.length,u.length,s.length,d.length];
   state.search='archivo exclusivo'; calls=0; const x=performance.now();
   const f=applyFilters('all');
   text.push(performance.now()-x);
   out.search_calls=calls; out.search_result=f.map(item=>item.id);
  }
 } finally {state.search=''; newsSearchText=old;}
 return {...out, feed, dashboard, text};
}"""

def main():
    CountRegressions.setUpClass()
    try:
        for width in (390, 1440):
            case = CountRegressions()
            case.setUp()
            try:
                case.page.set_viewport_size({'width':width,'height':830})
                case.open()
                case.page.wait_for_function('() => state.historyLoaded', timeout=10000)
                value=case.page.evaluate(CASE)
                assert value['counts']==[5000,5000,0,5000], value
                assert value['search_result']==['history-4999'], value
                assert value['search_calls']==5000 and not case.errors, (value,case.errors)
                timings={key+'_median_ms':round(median(value.pop(key)[3:]),3) for key in ('feed','dashboard','text')}
                print(json.dumps({'width':width, **timings, **value}),flush=True)
            finally:
                case.tearDown()
    finally:
        CountRegressions.tearDownClass()

if __name__=='__main__':
    main()
