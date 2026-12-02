import { formatAmount } from 'lib';
import { SwapActionTypesEnum } from 'types';

export const calculateMinimumReceived = ({
  amountOutMin,
  secondAmount,
  isFixedOutput,
  swapActionType,
  secondTokenDecimals
}: {
  secondAmount?: string;
  amountOutMin?: string;
  isFixedOutput: boolean;
  secondTokenDecimals?: number;
  swapActionType?: SwapActionTypesEnum;
}) => {
  if (!amountOutMin || !secondAmount) return;

  if (isFixedOutput || swapActionType !== SwapActionTypesEnum.swap) {
    return formatAmount({ input: secondAmount, decimals: secondTokenDecimals });
  }

  return formatAmount({ input: amountOutMin, decimals: secondTokenDecimals });
};
