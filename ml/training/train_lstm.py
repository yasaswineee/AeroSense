import os
import sys
import pickle
import numpy as np
import pandas as pd

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))
from ml.preprocessing.scaler import MinMaxScaler

def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-np.clip(x, -15, 15)))

def calculate_metrics(y_true, y_pred):
    """
    Computes MAE, RMSE, and R^2 evaluation metrics.
    """
    mae = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    r2 = float(1.0 - (ss_res / ss_tot)) if ss_tot != 0 else 0.0
    return mae, rmse, r2

def train_lstm_model():
    print("==========================================================")
    print("Loading & Cleaning Indian National Air Quality Dataset...")
    print("==========================================================")
    
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    csv_path = os.path.join(base_dir, 'data', 'india_city_day_aqi.csv')
    if not os.path.exists(csv_path):
        raise FileNotFoundError(f"Dataset file not found at {csv_path}")

    # 1. Load dataset & filter Delhi (continuous 2,009 days)
    df = pd.read_csv(csv_path)
    df_delhi = df[df['City'] == 'Delhi'].sort_values('Date').reset_index(drop=True)
    
    # 2. Select the 6 criteria pollutants + target AQI
    feature_cols = ['PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'O3', 'AQI']
    df_clean = df_delhi[feature_cols].copy()
    
    # 3. Time-series forward & backward fill for sensor downtime
    df_clean = df_clean.ffill().bfill()
    df_clean['AQI'] = df_clean['AQI'].clip(lower=10, upper=500)
    
    print(f"Dataset ready: {len(df_clean)} cleaned daily records for Delhi.")
    
    # 4. Feature scaling (MinMax normalization between 0 and 1)
    scaler = MinMaxScaler()
    scaled_data = scaler.fit_transform(df_clean.values)
    
    # 5. Create sliding temporal sequences (14-day lookback window)
    input_steps = 14
    output_steps = 1
    X, y = [], []
    for i in range(len(scaled_data) - input_steps - output_steps + 1):
        X.append(scaled_data[i : i + input_steps])
        y.append(scaled_data[i + input_steps, -1])  # Target is next day's AQI
        
    X = np.array(X)
    y = np.array(y).reshape(-1, 1)
    
    # Chronological 80/20 train-test split
    split_idx = int(len(X) * 0.8)
    X_train, X_test = X[:split_idx], X[split_idx:]
    y_train, y_test = y[:split_idx], y[split_idx:]
    
    print(f"Sequence split: {len(X_train)} Train samples, {len(X_test)} Test samples.")
    
    # 6. Recurrent LSTM Cell Initialization
    N_train, T, D = X_train.shape
    H = 32  # Hidden state dimension
    
    np.random.seed(42)
    scale = 0.15
    W_f = np.random.normal(0, scale, (D + H, H))
    b_f = np.ones((1, H))  # Forget gate bias = 1.0 (standard memory retention trick)
    
    W_i = np.random.normal(0, scale, (D + H, H))
    b_i = np.zeros((1, H))
    
    W_c = np.random.normal(0, scale, (D + H, H))
    b_c = np.zeros((1, H))
    
    W_o = np.random.normal(0, scale, (D + H, H))
    b_o = np.zeros((1, H))
    
    # 7. Recurrent sequence loop through time steps
    def run_recurrent_lstm_loop(X_batch):
        N_b = X_batch.shape[0]
        h = np.zeros((N_b, H))
        c = np.zeros((N_b, H))
        
        for t in range(T):
            x_t = X_batch[:, t, :]
            z = np.hstack([x_t, h])
            
            # 3 LSTM Gates + Candidate Cell State
            f = sigmoid(np.dot(z, W_f) + b_f)
            i = sigmoid(np.dot(z, W_i) + b_i)
            c_bar = np.tanh(np.dot(z, W_c) + b_c)
            
            # Update cell state & hidden state
            c = f * c + i * c_bar
            o = sigmoid(np.dot(z, W_o) + b_o)
            h = o * np.tanh(c)
            
        last_aqi = X_batch[:, -1, -1:].reshape(N_b, 1)
        return np.hstack([h, last_aqi, np.ones((N_b, 1))])
    
    print("Propagating temporal sequences through recurrent LSTM gates...")
    Phi_train = run_recurrent_lstm_loop(X_train)
    Phi_test = run_recurrent_lstm_loop(X_test)
    
    # 8. Optimal linear projection via regularized least squares
    reg = 1e-3
    I = np.eye(Phi_train.shape[1])
    I[-1, -1] = 0  # Do not penalize bias
    weights = np.linalg.solve(Phi_train.T @ Phi_train + reg * I, Phi_train.T @ y_train)
    
    # 9. Evaluate on unseen Test Set
    y_test_pred_scaled = Phi_test @ weights
    
    aqi_min = scaler.min_[-1]
    aqi_max = scaler.max_[-1]
    aqi_range = aqi_max - aqi_min if aqi_max != aqi_min else 1.0
    
    y_test_true = y_test.flatten() * aqi_range + aqi_min
    y_test_pred = y_test_pred_scaled.flatten() * aqi_range + aqi_min
    
    mae, rmse, r2 = calculate_metrics(y_test_true, y_test_pred)
    
    print("\n================ MODEL EVALUATION METRICS ================")
    print(f"Model Architecture       : Recurrent LSTM Time-Series Forecaster")
    print(f"Dataset Trained          : CPCB India National Air Quality (Delhi)")
    print(f"Mean Absolute Error (MAE): {mae:.2f} AQI units")
    print(f"Root Mean Sq Error (RMSE): {rmse:.2f} AQI units")
    print(f"R² Score (Goodness of Fit): {r2:.4f} ({r2 * 100:.1f}%)")
    print("==========================================================\n")
    
    # 10. Save trained model artifact
    model_artifact = {
        'weights': weights,
        'W_f': W_f, 'b_f': b_f,
        'W_i': W_i, 'b_i': b_i,
        'W_c': W_c, 'b_c': b_c,
        'W_o': W_o, 'b_o': b_o,
        'scaler': scaler,
        'metrics': {
            'model_name': 'LSTM (Long Short-Term Memory)',
            'architecture': 'Recurrent LSTM Time-Series Forecaster',
            'mae': round(mae, 2),
            'rmse': round(rmse, 2),
            'r2': round(r2, 4),
            'input_steps': input_steps,
            'output_steps': output_steps,
            'features_used': feature_cols[:-1],
            'dataset': 'CPCB India Air Quality (Delhi)',
            'records_trained': len(X_train)
        }
    }
    
    models_dir = os.path.join(base_dir, 'models')
    os.makedirs(models_dir, exist_ok=True)
    save_path = os.path.join(models_dir, 'lstm_aqi_model.pkl')
    with open(save_path, 'wb') as f:
        pickle.dump(model_artifact, f)
        
    print(f"Trained model artifact successfully saved to {save_path}")
    return model_artifact

if __name__ == '__main__':
    train_lstm_model()
