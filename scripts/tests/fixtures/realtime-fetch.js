const mode = process.env.TEST_REALTIME_RESPONSE;
const service = "SeoulMetroFaciInfo";

function facility(id, type = "EV", status = "사용가능") {
  return {
    STN_CD: "0150", STN_NM: "서울역(1)", ELVTR_NM: id,
    ELVTR_SE: type, USE_YN: status,
  };
}

const firstPage = [
  facility("escalator", "ES"),
  facility("wheelchair-lift", "WL"),
  ...Array.from({ length: 998 }, (_, i) => facility(`elevator-${i}`)),
];
const lastPage = [facility("page-two-fault", "EV", "고장")];

function page(rows, total, code = "INFO-000") {
  return { [service]: { RESULT: { CODE: code }, list_total_count: total, row: rows } };
}

globalThis.fetch = async (input) => {
  const [, key, format, name, start, end] = new URL(input).pathname.split("/");
  if (key !== "fixture" || format !== "json") throw new Error("Unexpected fixture request");
  if (name === service) {
    console.log(`fixture page ${start}-${end}`);
    if (start === "1") {
      switch (mode) {
        case "short": return Response.json(page(firstPage.slice(0, -1), 1001));
        case "bad-total": return Response.json(page(firstPage, null));
        case "beyond-cap": return Response.json(page(firstPage, 10001));
        case "empty": return Response.json(page([], 0));
        case "exact": return Response.json(page(firstPage, 1000));
        default: return Response.json(page(firstPage, 1001));
      }
    }
    if (start === "1001") {
      switch (mode) {
        case "timeout": throw new Error("synthetic timeout requesting page 2");
        case "body-error":
        case "no-success": return Response.json({ RESULT: { CODE: "ERROR-500" } });
        case "nested-error": return Response.json(page(lastPage, 1001, "ERROR-500"));
        case "changed-total": return Response.json(page(lastPage, 1000));
        case "invalid-rows": return Response.json(page({}, 1001));
        default: return Response.json(page(lastPage, 1001));
      }
    }
    throw new Error("Unexpected fixture page");
  }
  if (name === "tbTraficMovwk" && mode !== "no-success") {
    return Response.json({ [name]: { row: [{
      RAIL_OPR_ISTT_CD: "0150", STATN_NM: "서울역", MOVWK_NO: "independent",
      OPER_STTS_CD: "01", LN_NM: "1호선",
    }] } });
  }
  if (name === "tbTraficSftyPlatform" || name === "tbTraficMovwk") {
    return Response.json({ [name]: { row: [] } });
  }
  throw new Error("Unexpected fixture source");
};
