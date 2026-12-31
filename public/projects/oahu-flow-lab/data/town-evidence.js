// Generated from the fare and growth models by scripts/oahu-flow-lab/town-evidence.mjs
export const reference={
  "population": {
    "2025": 988703,
    "2030": 1033600,
    "2040": 1054670,
    "2050": 1060110
  },
  "travel": {
    "original": {
      "2025": {
        "amount": 60000,
        "rides": 20653.134971,
        "peak": 0.890721,
        "denied": 0,
        "cars": 28051.687564,
        "line": "TheBus E",
        "freeAvoided": 1264.967315,
        "freePeak": 1.016693,
        "freeDenied": 1.162354
      },
      "2050": {
        "amount": 64333,
        "rides": 21912.135354,
        "peak": 0.792965,
        "denied": 0,
        "cars": 30285.035342,
        "line": "TheBus E",
        "freeAvoided": 1340.436109,
        "freePeak": 0.905111,
        "freeDenied": 0
      }
    },
    "balanced": {
      "2025": {
        "amount": 60000,
        "rides": 20102.157302,
        "peak": 0.890721,
        "denied": 0,
        "cars": 28479.025377,
        "line": "TheBus E",
        "freeAvoided": 1294.639854,
        "freePeak": 1.016693,
        "freeDenied": 1.162354
      },
      "2050": {
        "amount": 64333,
        "rides": 21349.617116,
        "peak": 0.792965,
        "denied": 0,
        "cars": 30723.327692,
        "line": "TheBus E",
        "freeAvoided": 1373.391303,
        "freePeak": 0.905111,
        "freeDenied": 0
      }
    },
    "phased": {
      "2025": {
        "amount": 60000,
        "rides": 18553.927158,
        "peak": 1.267025,
        "denied": 87.606158,
        "cars": 29647.22678,
        "line": "Koʻolauloa–Town express",
        "freeAvoided": 1221.081307,
        "freePeak": 1.421094,
        "freeDenied": 202.085074
      },
      "2050": {
        "amount": 64333,
        "rides": 19828.334443,
        "peak": 1.162228,
        "denied": 33.009134,
        "cars": 31870.259664,
        "line": "Koʻolauloa–Town express",
        "freeAvoided": 1318.661286,
        "freePeak": 1.303117,
        "freeDenied": 110.719439
      }
    },
    "inland": {
      "2025": {
        "amount": 60000,
        "rides": 17802.119376,
        "peak": 1.898037,
        "denied": 267.471424,
        "cars": 30093.284673,
        "line": "TheBus E",
        "freeAvoided": 1139.507619,
        "freePeak": 2.074746,
        "freeDenied": 430.058107
      },
      "2050": {
        "amount": 64333,
        "rides": 18897.86934,
        "peak": 2.030274,
        "denied": 249.80933,
        "cars": 32394.225444,
        "line": "TheBus E",
        "freeAvoided": 1224.350473,
        "freePeak": 2.198547,
        "freeDenied": 374.432166
      }
    },
    "today": {
      "2025": {
        "amount": 60000,
        "rides": 8673.906794,
        "peak": 2.819871,
        "denied": 1909.671001,
        "cars": 36160.337875,
        "line": "TheBus C",
        "freeAvoided": 613.092328,
        "freePeak": 3.176956,
        "freeDenied": 2445.189955
      },
      "2050": {
        "amount": 64333,
        "rides": 8901.373023,
        "peak": 3.613715,
        "denied": 2280.269096,
        "cars": 38943.670559,
        "line": "TheBus C",
        "freeAvoided": 623.2066,
        "freePeak": 4.07236,
        "freeDenied": 2834.748011
      }
    }
  },
  "pricing": {
    "sensitivity": [
      {
        "response": 0,
        "trips": 20653.134971,
        "fewerCars": 0,
        "peak": 0.890721,
        "value": 0,
        "missed": 0
      },
      {
        "response": 0.1,
        "trips": 21460.403284,
        "fewerCars": 645.81465,
        "peak": 0.952368,
        "value": 1582961.349071,
        "missed": 0
      },
      {
        "response": 0.2,
        "trips": 22233.864091,
        "fewerCars": 1264.967315,
        "peak": 1.016693,
        "value": 2992005.987503,
        "missed": 1.162354
      },
      {
        "response": 0.4,
        "trips": 23653.640039,
        "fewerCars": 2404.208449,
        "peak": 1.146078,
        "value": 5272667.366713,
        "missed": 12.978953
      }
    ],
    "service": {
      "changes": [
        {
          "id": "current-bus-E",
          "name": "TheBus E",
          "mode": "bus",
          "before": 41.188,
          "after": 39,
          "vehicles": 0,
          "prior": 1.016693,
          "ratio": 0.996955
        }
      ],
      "warnings": [],
      "after": 0.996955,
      "denied": 0,
      "vehicleChange": 0,
      "extraCost": 162714.114483,
      "riders": 22251.98686,
      "originalCost": 642907923.041238,
      "originalPeak": 1.016693
    },
    "peak": 0.890721,
    "line": "TheBus E",
    "freePeak": 1.016693,
    "denied": 1.162354,
    "extra": 1580.72912,
    "avoided": 1264.967315,
    "benefit": 2992005.987503,
    "need": 10091068.441272
  }
};
