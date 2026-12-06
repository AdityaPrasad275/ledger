import { useState } from "react";
import { CategoryForm } from "./CategoryForm";
import { useLedger } from "../../state/useLedger";
import { formatMoney } from "../../lib/money";

export function CategoriesScreen() {
  const { state, applyWrite } = useLedger();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Categories</h2>
        <button
          className="link"
          type="button"
          onClick={() => setAdding((current) => !current)}
        >
          {adding ? "close" : "+ category"}
        </button>
      </header>

      {adding && (
        <CategoryForm
          categories={state?.categories ?? []}
          onSaved={applyWrite}
          onClose={() => setAdding(false)}
        />
      )}

      {state === null ? (
        <p className="empty">loading…</p>
      ) : state.categories.length === 0 ? (
        <p className="empty">
          No categories yet. Add what money is for — food, rent, salary.
        </p>
      ) : (
        <ul className="list">
          {state.categories.map((category) => {
            const depth = category.path.split("/").length - 1;
            return (
              <li
                className="row category-row"
                key={category.id}
                style={{ paddingLeft: `${depth * 1.1}rem` }}
              >
                <span className="row-main">
                  {depth > 0 && <span className="branch">└</span>}
                  <span className="row-name">{category.name}</span>
                  <span className={`kind kind-${category.kind}`}>
                    {category.kind === "expense" ? "spending" : "income"}
                  </span>
                </span>
                <span className="value">{formatMoney(category.totalPaise)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
