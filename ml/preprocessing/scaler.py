import numpy as np

class MinMaxScaler:
    def __init__(self):
        self.min_ = None
        self.max_ = None
        
    def fit_transform(self, data):
        data = np.array(data)
        self.min_ = np.min(data, axis=0)
        self.max_ = np.max(data, axis=0)
        # Avoid division by zero
        range_ = np.where(self.max_ - self.min_ == 0, 1.0, self.max_ - self.min_)
        return (data - self.min_) / range_
        
    def transform(self, data):
        data = np.array(data)
        range_ = np.where(self.max_ - self.min_ == 0, 1.0, self.max_ - self.min_)
        return (data - self.min_) / range_
        
    def inverse_transform_aqi(self, scaled_aqi, aqi_col_idx=-1):
        aqi_min = self.min_[aqi_col_idx]
        aqi_max = self.max_[aqi_col_idx]
        range_ = aqi_max - aqi_min if aqi_max != aqi_min else 1.0
        return scaled_aqi * range_ + aqi_min

def create_sequences(data, input_steps=24, output_steps=6):
    """
    Creates time-series sliding window sequences.
    X: shape (samples, input_steps, features)
    y: shape (samples, output_steps)
    """
    X, y = [], []
    for i in range(len(data) - input_steps - output_steps + 1):
        X.append(data[i : i + input_steps])
        # Target is AQI column (last column) for next output_steps
        y.append(data[i + input_steps : i + input_steps + output_steps, -1])
    return np.array(X), np.array(y)
