import { gql } from '@apollo/client';
import { SwapRouteType } from 'types';
import {
  pairAttributes,
  esdtAttributes,
  transactionAttributes,
  smartSwapPairAttributes
} from '../attributes';

const transactionsPlaceholder = 'TRANSACTIONS_PLACEHOLDER';

const transactionsString = `
  transactions {
    ${transactionAttributes}
  }
`;

const swapString = `
  query swapPackageSwapRoute (
    $amountIn: String
    $amountOut: String
    $tokenInID: String!
    $tokenOutID: String!
    $tolerance: Float!
    $sender: String
  ) {
    swap(
      amountIn: $amountIn
      amountOut: $amountOut
      tokenInID: $tokenInID
      tokenOutID: $tokenOutID
      tolerance: $tolerance
      sender: $sender
    ) {
      amountIn
      tokenInID
      tokenInPriceUSD
      tokenInExchangeRateDenom

      amountOut
      amountOutMin
      tokenOutID
      tokenOutPriceUSD
      tokenOutExchangeRateDenom

      swapType
      tokenRoute
      pricesImpact

      maxPriceDeviationPercent
      tokensPriceDeviationPercent

      intermediaryAmounts
      pairs {
        ${pairAttributes}
      }
      smartSwap {
        source
        feeToken {
          ${esdtAttributes}
        }
        feeAmount
        feePercentage
        amountOut
        amountOutMin
        tokenOutExchangeRateDenom
        tokenInExchangeRateDenom
        tokensPriceDeviationPercent
        routes {
          pairs {
            ${smartSwapPairAttributes}
          }
          tokenRoute
          pricesImpact
          intermediaryAmounts
        }
      }
      ${transactionsPlaceholder}
    }
  }
`;

export const swapQuery = gql`
  ${swapString.replace(transactionsPlaceholder, transactionsString)}
`;

export const swapWithoutTransactionsQuery = gql`
  ${swapString.replace(transactionsPlaceholder, '')}
`;

export interface SwapRouteQueryResponseType {
  swap: SwapRouteType;
}
