import React from 'react'
export function Mark() {
  return (
    <svg width="60" height="32" viewBox="0 0 66 34" fill="none" aria-hidden="true">
      {['#007763', '#119c9b', '#003c43'].map((c, i) => (
        <path
          key={i}
          d={
            'M' +
            (9 - 4 * i) +
            ' ' +
            (13 + 7 * i) +
            ' C ' +
            (26 - 4 * i) +
            ' ' +
            (-8 + 7 * i) +
            ' ' +
            (38 - 4 * i) +
            ' ' +
            (28 + 7 * i) +
            ' ' +
            (65 - 4 * i) +
            ' ' +
            (4 + 7 * i) +
            ' C ' +
            (43 - 4 * i) +
            ' ' +
            (35 + 7 * i) +
            ' ' +
            (26 - 4 * i) +
            ' ' +
            (-2 + 7 * i) +
            ' ' +
            (9 - 4 * i) +
            ' ' +
            (13 + 7 * i)
          }
          fill={c}
          stroke={c}
          strokeWidth=".7"
        />
      ))}
    </svg>
  )
}
