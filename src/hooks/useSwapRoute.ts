import { useEffect, useMemo, useRef, useState } from 'react';
import { OperationVariables } from '@apollo/client';
import BigNumber from 'bignumber.js';
import { useAuthorizationContext } from 'components/SwapAuthorizationProvider';
import { FIXED_INPUT, FIXED_OUTPUT, POLLING_INTERVAL } from 'constants/general';
import { IPlainTransactionObject } from 'lib';
import {
  swapQuery,
  wrapEgldQuery,
  unwrapEgldQuery,
  SwapRouteQueryResponseType,
  swapWithoutTransactionsQuery
} from 'queries';
import {
  EsdtType,
  SwapRouteType,
  SwapActionTypesEnum,
  WrappingQueryResponseType
} from 'types';
import { translateSwapError, getSwapActionType } from 'utils';
import { useQueryWrapper } from './useQueryWrapper';

export interface GetSwapRouteType {
  sender?: string;
  amountIn?: string;
  tokenInID: string;
  amountOut?: string;
  tokenOutID: string;
  tolerancePercentage?: number;
  wrappingAmount?: string; // used only by wrapping queries
}

export interface GetSwapRouteVariablesType extends Omit<
  GetSwapRouteType,
  'tolerancePercentage'
> {
  tolerance?: number;
}

export interface UseSwapRouteType {
  swapRouteError?: string;
  swapRoute?: SwapRouteType;
  isSwapRouteError?: boolean;
  isAmountInLoading: boolean;
  isSwapRouteLoading: boolean;
  isAmountOutLoading: boolean;
  transactions?: IPlainTransactionObject[];
  swapActionType?: SwapActionTypesEnum;
  previousFetchVariables: React.MutableRefObject<
    GetSwapRouteVariablesType | undefined
  >;
  getSwapRoute: (props: GetSwapRouteType) => void;
  refetch: (variables?: Partial<OperationVariables>) => void;
}

export const useSwapRoute = ({
  wrappedEgld,
  hasEnoughBalance = true, // this is default true in order to not break the logic for dapps that do not send hasEnoughBalance
  isPollingEnabled = false,
  pollingIntervalMiliseconds = POLLING_INTERVAL
}: {
  wrappedEgld?: EsdtType;
  hasEnoughBalance?: boolean;
  isPollingEnabled?: boolean;
  pollingIntervalMiliseconds?: number;
}): UseSwapRouteType => {
  const { client, sender, isAuthenticated } = useAuthorizationContext();

  if (!client) {
    throw new Error('Swap GraphQL client not initialized');
  }

  const [variables, setVariables] = useState<GetSwapRouteType>();
  const [swapRoute, setSwapRoute] = useState<SwapRouteType>();
  const [swapRouteError, setSwapRouteError] = useState<string>();

  const previousFetchVariablesRef = useRef<GetSwapRouteVariablesType>();

  const swapActionType = useMemo(
    () =>
      getSwapActionType({
        firstTokenId: variables?.tokenInID,
        secondTokenId: variables?.tokenOutID,
        wrappedEgld
      }),
    [variables, wrappedEgld]
  );

  const query = useMemo(() => {
    if (swapActionType === SwapActionTypesEnum.wrap) return wrapEgldQuery;
    if (swapActionType === SwapActionTypesEnum.unwrap) return unwrapEgldQuery;

    return isAuthenticated && hasEnoughBalance
      ? swapQuery
      : swapWithoutTransactionsQuery;
  }, [isAuthenticated, swapActionType, hasEnoughBalance]);

  const skip = useMemo(() => {
    if (!variables) return true;

    const { amountIn, amountOut } = variables;
    const hasAmount = Boolean(amountIn ?? amountOut);

    if (!hasAmount) return true;

    return false;
  }, [variables]);

  const finalVariables = useMemo(() => {
    if (!variables) return variables;

    return {
      ...variables,
      sender: hasEnoughBalance ? sender : undefined
    };
  }, [variables, sender, hasEnoughBalance]);

  const { data, error, refetch, isRefetching, isLoading, isError } =
    useQueryWrapper<SwapRouteQueryResponseType | WrappingQueryResponseType>({
      query,
      queryOptions: {
        skip,
        client,
        variables: finalVariables
      },
      isPollingEnabled,
      pollingIntervalMiliseconds
    });

  const handleOnCompleted = () => {
    if (!variables) {
      setSwapRoute(undefined);
      setSwapRouteError(translateSwapError({ serviceError: error?.message }));
      return;
    }

    switch (swapActionType) {
      case SwapActionTypesEnum.wrap:
      case SwapActionTypesEnum.unwrap:
        const wrapTx = (data as WrappingQueryResponseType)?.wrapEgld;
        const unwrapTx = (data as WrappingQueryResponseType)?.unwrapEgld;
        const tx = wrapTx ?? unwrapTx;

        const swapType = variables.amountIn ? FIXED_INPUT : FIXED_OUTPUT;
        const amount = variables.amountIn ?? variables.amountOut;

        const wrappingSwapRoute: SwapRouteType = {
          amountIn: amount ?? '0',
          tokenInID: variables.tokenInID,
          tokenInPriceUSD: wrappedEgld?.price ?? '0',
          tokenInExchangeRateDenom: '1',
          maxPriceDeviationPercent: 0,
          tokensPriceDeviationPercent: 0,

          amountOut: amount ?? '0',
          amountOutMin: amount ?? '0',
          tokenOutID: variables.tokenOutID,
          tokenOutPriceUSD: wrappedEgld?.price ?? '0',
          tokenOutExchangeRateDenom: '1',

          swapType,
          tokenRoute: [],
          pricesImpact: [],

          intermediaryAmounts: [],
          pairs: [],
          transactions: tx ? [tx] : [],
          smartSwap: null
        };

        // ignore errors for wrapping because the endpoints don't work when not authenticated
        setSwapRouteError(undefined);
        setSwapRoute(wrappingSwapRoute);
        break;
      default:
        const swap = (data as SwapRouteQueryResponseType)?.swap;

        const translatedError = translateSwapError({
          serviceError: error?.message,
          lossPercentage: new BigNumber(swap?.maxPriceDeviationPercent)
            .times(100)
            .toString(10)
        });

        // we do not set partial routes
        setSwapRouteError(translatedError);
        setSwapRoute(translatedError ? undefined : swap);
    }
  };

  const getSwapRoute = ({
    amountIn,
    amountOut,
    tokenInID,
    tokenOutID,
    tolerancePercentage = 1
  }: GetSwapRouteType) => {
    if (!amountIn && !amountOut) {
      setVariables(undefined);
      return;
    }

    const guardedTolerancePercentage =
      tolerancePercentage < 0 || tolerancePercentage > 100
        ? 1
        : tolerancePercentage;

    const variables: GetSwapRouteVariablesType = {
      amountIn,
      amountOut,
      tokenInID,
      tokenOutID,
      wrappingAmount: amountIn ?? amountOut,
      tolerance: guardedTolerancePercentage / 100
    };

    setVariables(variables);
    previousFetchVariablesRef.current = variables;
  };

  useEffect(handleOnCompleted, [data, error, variables]);

  const isAmountOutLoading = Boolean(
    (isLoading || isRefetching) && previousFetchVariablesRef.current?.amountIn
  );

  const isAmountInLoading = Boolean(
    (isLoading || isRefetching) && previousFetchVariablesRef.current?.amountOut
  );

  return {
    refetch,
    getSwapRoute,
    swapRoute,
    swapActionType,
    swapRouteError,
    isAmountInLoading,
    isAmountOutLoading,
    isSwapRouteError: isError,
    isSwapRouteLoading: isLoading,
    transactions: swapRoute?.transactions,
    previousFetchVariables: previousFetchVariablesRef
  };
};
